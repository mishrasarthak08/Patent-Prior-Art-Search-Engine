"""
Prior-art retrieval benchmark on the authentic EPO H01M corpus (CLEF-IP-style).

Queries      claim 1 of every corpus document crawled from an H01M publication block that has at
             least one examiner citation to another corpus document published before the query's
             priority date.
Relevance    the examiner-cited corpus documents (search-report / B561 citations). Judgments are
             incomplete: uncited but relevant documents count as misses, so absolute numbers are
             conservative and best read comparatively across configurations.
Protocol     prior-art cutoff = query priority date (strictly before); the query's own patent
             family is excluded; families are collapsed and a hit on any family member counts.
Systems      bm25_claim, bm25_elements (RRF), dense_elements (RRF), hybrid (RRF), hybrid_rerank
             (local cross-encoder over the top RERANK_CANDIDATES). No external AI is used.
Evidence     for hybrid_rerank, quote verification of every evidence cell in the top 10, and
             agreement with examiner-cited paragraphs/claims where the search report names them.

    python scripts/eval/run_benchmark.py [--limit N] [--out eval/results]

Nothing in the output is hand-edited; reports are generated from this run.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import platform
import re
import statistics
import sys
import time
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.app.config import get_settings  # noqa: E402
from backend.app.corpus.store import iter_jsonl_gz  # noqa: E402
from backend.app.db.session import SessionLocal, configure_database  # noqa: E402
from backend.app.evaluation.metrics import (  # noqa: E402
    bootstrap_ci,
    mean,
    ndcg_at_k,
    precision_at_k,
    recall_at_k,
    reciprocal_rank,
)
from backend.app.evidence.verify import verify_quote  # noqa: E402
from backend.app.privacy.policy import ExternalAIGate, PrivacyPolicy  # noqa: E402
from backend.app.retrieval.engine import RetrievalEngine  # noqa: E402
from backend.app.retrieval.models import SearchFilters  # noqa: E402
from backend.app.retrieval.pipeline import (  # noqa: E402
    SearchRequestSpec,
    SearchRun,
    apply_rerank,
    evidence_for,
    fuse_lists,
    stage_decompose,
    stage_dense,
    stage_lexical,
)

SYSTEMS = ["bm25_claim", "bm25_elements", "dense_elements", "hybrid", "hybrid_rerank"]
POLICY = PrivacyPolicy(allow_external_ai=False, persist=False, reasons=("benchmark",))
_PARA = re.compile(r"\[(\d{4})\](?:\s*-\s*(?:paragraph\s*)?\[(\d{4})\])?")
_CLAIMS = re.compile(r"claims?\s+(\d+)(?:\s*-\s*(\d+))?")


def cited_locations(passages: str | None) -> tuple[set[str], set[str]]:
    """Paragraph numbers and claim numbers named in an examiner's rel-passage text."""
    paras: set[str] = set()
    claims: set[str] = set()
    if not passages:
        return paras, claims
    text = passages.lower()
    for a, b in _PARA.findall(text):
        lo, hi = int(a), int(b or a)
        if 0 <= hi - lo <= 200:
            paras.update(f"{i:04d}" for i in range(lo, hi + 1))
    for a, b in _CLAIMS.findall(text):
        lo, hi = int(a), int(b or a)
        if 0 <= hi - lo <= 100:
            claims.update(str(i) for i in range(lo, hi + 1))
    return paras, claims


def build_queries(corpus_path: str, snapshot: Any) -> list[dict[str, Any]]:
    queries = []
    for rec in iter_jsonl_gz(corpus_path):
        if "block" not in rec.get("corpus_roles", []) or rec["id"] not in snapshot.docs:
            continue
        cutoff = rec.get("priority_date") or rec.get("filing_date")
        claim1 = next((p["text"] for p in rec["passages"] if p["section"] == "CLAIM" and p.get("number") == "1"), None)
        if not cutoff or not claim1 or len(claim1) < 40:
            continue
        family = snapshot.docs[rec["id"]].family_id
        relevant: dict[str, dict[str, Any]] = {}
        for c in rec["citations"]:
            cid = c.get("id")
            if c.get("source") != "examiner" or cid not in snapshot.docs or cid == rec["id"]:
                continue
            d = snapshot.docs[cid]
            if d.family_id == family or not d.effective_date or d.effective_date >= cutoff:
                continue
            relevant[cid] = {"category": c.get("category"), "passages": c.get("passages")}
        if relevant:
            queries.append(
                {
                    "id": rec["id"],
                    "claim": claim1,
                    "cutoff": cutoff,
                    "family": family,
                    "exclude": sorted(snapshot.families.get(family, [rec["id"]])),
                    "relevant": relevant,
                }
            )
    return sorted(queries, key=lambda q: q["id"])


def family_ranked(ids: list[str], snapshot: Any) -> list[str]:
    seen, out = set(), []
    for d in ids:
        f = snapshot.docs[d].family_id
        if f not in seen:
            seen.add(f)
            out.append(f)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--out", default="eval/results")
    args = ap.parse_args()

    # The benchmark always measures the reranker, whatever the deployment default is.
    s = get_settings().model_copy(update={"RERANKER_PROVIDER": "local"})
    configure_database(s.normalized_database_url)
    engine = RetrievalEngine(s, ExternalAIGate(), ("AUTHENTIC",))
    with SessionLocal() as db:
        snap = engine.load_corpus(db)
    engine.start_dense_build(blocking=True)
    if not engine.dense_ready:
        raise SystemExit(f"dense index unavailable: {engine.dense_error}")
    if engine.local_reranker is None:
        raise SystemExit("local cross-encoder unavailable; the benchmark needs it")
    engine.warm_reranker()

    queries = build_queries(s.CORPUS_PATH, snap)
    if args.limit:
        queries = queries[: args.limit]
    print(f"{len(queries)} queries, {sum(len(q['relevant']) for q in queries)} relevance judgments", flush=True)

    per_query: list[dict[str, Any]] = []
    latency: dict[str, list[float]] = {k: [] for k in ["decompose", "lexical", "dense", "fusion", "rerank", "evidence"]}
    ev_total = ev_verified = ev_with_quote = 0
    agree_pairs = agree_hits = 0
    for qi, q in enumerate(queries, 1):
        filters = SearchFilters(prior_art_cutoff=q["cutoff"], exclude_doc_ids=q["exclude"], deduplicate_families=True)
        spec = SearchRequestSpec(
            claim=q["claim"], filters=filters, policy=POLICY, top_k=20, deadline=time.monotonic() + 600
        )
        run = SearchRun(spec=spec, snapshot=snap)
        t = time.perf_counter()
        stage_decompose(run, engine)
        latency["decompose"].append(time.perf_counter() - t)
        t = time.perf_counter()
        stage_lexical(run, engine)
        latency["lexical"].append(time.perf_counter() - t)
        t = time.perf_counter()
        stage_dense(run, engine)
        latency["dense"].append(time.perf_counter() - t)
        if run.stages["dense"].status != "COMPLETED":
            raise SystemExit(f"dense stage {run.stages['dense'].status} for {q['id']}")
        lists = run.lists
        t = time.perf_counter()
        rankings: dict[str, list[str]] = {}
        bm25_claim, _ = fuse_lists({"lexical:claim": lists["lexical:claim"]}, snap, filters, s.RRF_K)
        rankings["bm25_claim"] = [c.doc_id for c in bm25_claim]
        lex, _ = fuse_lists({k: v for k, v in lists.items() if k.startswith("lexical:")}, snap, filters, s.RRF_K)
        rankings["bm25_elements"] = [c.doc_id for c in lex]
        den, _ = fuse_lists({k: v for k, v in lists.items() if k.startswith("dense:")}, snap, filters, s.RRF_K)
        rankings["dense_elements"] = [c.doc_id for c in den]
        run.fused, run.collapsed = fuse_lists(lists, snap, filters, s.RRF_K)
        run.order = [c.doc_id for c in run.fused]
        rankings["hybrid"] = list(run.order)
        latency["fusion"].append(time.perf_counter() - t)
        t = time.perf_counter()
        apply_rerank(run, engine, run.order[: s.RERANK_CANDIDATES])
        latency["rerank"].append(time.perf_counter() - t)
        if run.stages["rerank"].status != "COMPLETED":
            raise SystemExit(f"rerank {run.stages['rerank'].status}: {run.stages['rerank'].detail}")
        rankings["hybrid_rerank"] = list(run.order)
        t = time.perf_counter()
        evidence_for(run, engine, run.order[:10])
        latency["evidence"].append(time.perf_counter() - t)

        rel_fam = {snap.docs[d].family_id for d in q["relevant"]}
        row: dict[str, Any] = {
            "query": q["id"],
            "relevant": sorted(q["relevant"]),
            "elements": len(run.decomposition.elements) if run.decomposition else 0,
        }
        for name, ids in rankings.items():
            fr = family_ranked(ids, snap)
            row[name] = {
                "p@5": precision_at_k(fr, rel_fam, 5),
                "r@10": recall_at_k(fr, rel_fam, 10),
                "r@20": recall_at_k(fr, rel_fam, 20),
                "mrr": reciprocal_rank(fr, rel_fam),
                "ndcg@10": ndcg_at_k(fr, rel_fam, 10),
                "top10": ids[:10],
            }
        # evidence integrity on the final top 10
        for doc_id in run.order[:10]:
            for ev in run.evidence.get(doc_id, []):
                ev_total += 1
                if ev.quote:
                    ev_with_quote += 1
                    p = snap.passages[ev.passage_id]  # type: ignore[index]
                    v = verify_quote(ev.quote, p.text, ev.char_start)
                    ev_verified += int(v.verified and p.text[ev.char_start : ev.char_end] == ev.quote)
            if doc_id in q["relevant"]:
                paras, claims = cited_locations(q["relevant"][doc_id]["passages"])
                if paras or claims:
                    agree_pairs += 1
                    hit = any(
                        (ev.section == "DESCRIPTION" and ev.passage_number in paras)
                        or (ev.section == "CLAIM" and ev.passage_number in claims)
                        for ev in run.evidence[doc_id]
                        if ev.quote
                    )
                    agree_hits += int(hit)
        per_query.append(row)
        if qi % 10 == 0 or qi == len(queries):
            print(f"  {qi}/{len(queries)} queries", flush=True)

    summary: dict[str, Any] = {}
    for name in SYSTEMS:
        summary[name] = {}
        for m in ["p@5", "r@10", "r@20", "mrr", "ndcg@10"]:
            vals = [r[name][m] for r in per_query]
            lo, hi = bootstrap_ci(vals)
            summary[name][m] = {"mean": round(mean(vals), 4), "ci95": [round(lo, 4), round(hi, 4)]}
        summary[name]["queries_with_hit@20"] = sum(1 for r in per_query if r[name]["r@20"] > 0)

    def pct(v: list[float], p: float) -> float:
        v = sorted(v)
        return round(1000 * v[min(len(v) - 1, int(p * len(v)))], 1) if v else 0.0

    lat = {
        k: {"median_ms": round(1000 * statistics.median(v), 1), "p95_ms": pct(v, 0.95)} for k, v in latency.items() if v
    }
    totals = [sum(latency[k][i] for k in latency) for i in range(len(per_query))]
    lat["end_to_end"] = {"median_ms": round(1000 * statistics.median(totals), 1), "p95_ms": pct(totals, 0.95)}

    result = {
        "generated_at": dt.datetime.now(dt.UTC).isoformat(),
        "corpus": {
            "documents": len(snap),
            "passages": len(snap.passages),
            "fingerprint": snap.fingerprint,
            "path": s.CORPUS_PATH,
        },
        "protocol": __doc__,
        "config": {
            "embedding_model": s.EMBEDDING_MODEL,
            "dense_sections": s.DENSE_SECTIONS,
            "reranker_model": s.RERANKER_MODEL,
            "rrf_k": s.RRF_K,
            "lexical_candidates": s.LEXICAL_CANDIDATES,
            "dense_candidates": s.DENSE_CANDIDATES,
            "rerank_candidates": s.RERANK_CANDIDATES,
            "decomposition": "rule_based",
            "external_ai": "none",
        },
        "environment": {
            "python": platform.python_version(),
            "machine": platform.machine(),
            "system": platform.system(),
        },
        "queries": len(per_query),
        "judgments": sum(len(r["relevant"]) for r in per_query),
        "summary": summary,
        "evidence": {
            "cells_top10": ev_total,
            "cells_with_quote": ev_with_quote,
            "quotes_verified": ev_verified,
            "quote_verification_rate": round(ev_verified / ev_with_quote, 4) if ev_with_quote else None,
            "examiner_location_pairs": agree_pairs,
            "examiner_location_agreement": agree_hits,
            "examiner_location_agreement_rate": round(agree_hits / agree_pairs, 4) if agree_pairs else None,
        },
        "latency": lat,
        "per_query": per_query,
    }
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / "epo_h01m_benchmark.json").write_text(json.dumps(result, indent=2))
    (out / "epo_h01m_benchmark.md").write_text(render_markdown(result))
    print(render_markdown(result))


def render_markdown(r: dict[str, Any]) -> str:
    lines = [
        "# EPO H01M prior-art benchmark (generated)",
        "",
        f"Generated {r['generated_at']} by `scripts/eval/run_benchmark.py`. Do not edit by hand.",
        "",
        f"- Corpus: {r['corpus']['documents']} authentic EP documents, {r['corpus']['passages']} passages (fingerprint `{r['corpus']['fingerprint'][:12]}`)",
        f"- Queries: {r['queries']} (claim 1 of H01M block documents); relevance judgments: {r['judgments']} examiner citations",
        f"- Dense: {r['config']['embedding_model']} over {', '.join(r['config']['dense_sections'])}; reranker: {r['config']['reranker_model']}; no external AI",
        "- Judgments are incomplete (only examiner-cited documents count as relevant), so absolute scores are conservative.",
        "",
        "| System | P@5 | R@10 | R@20 | MRR | nDCG@10 | queries with a hit in top 20 |",
        "|---|---|---|---|---|---|---|",
    ]
    for name in SYSTEMS:
        m = r["summary"][name]

        def f(k: str, m: dict[str, Any] = m) -> str:
            return f"{m[k]['mean']:.3f} [{m[k]['ci95'][0]:.3f}, {m[k]['ci95'][1]:.3f}]"

        lines.append(
            f"| {name} | {f('p@5')} | {f('r@10')} | {f('r@20')} | {f('mrr')} | {f('ndcg@10')} | {m['queries_with_hit@20']}/{r['queries']} |"
        )
    e = r["evidence"]
    lines += [
        "",
        "Brackets: 95% bootstrap confidence intervals over queries.",
        "",
        "## Evidence",
        "",
        f"- Evidence cells analysed (top 10 x limitations): {e['cells_top10']}; with a quote: {e['cells_with_quote']}",
        f"- Quotes re-verified verbatim at their stored offsets: {e['quotes_verified']}/{e['cells_with_quote']} ({e['quote_verification_rate']})",
        f"- Examiner-named locations (paragraphs/claims) available for {e['examiner_location_pairs']} retrieved relevant documents; "
        f"evidence cited one of those locations in {e['examiner_location_agreement']} ({e['examiner_location_agreement_rate']})",
        "",
        "## Latency (this machine, CPU only)",
        "",
        "| Stage | median ms | p95 ms |",
        "|---|---|---|",
    ]
    for k, v in r["latency"].items():
        lines.append(f"| {k} | {v['median_ms']} | {v['p95_ms']} |")
    lines.append("")
    return "\n".join(lines)


if __name__ == "__main__":
    main()
