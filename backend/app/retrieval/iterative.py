"""
Iterative search: standard search, then targeted follow-up for limitations with weak coverage.

1. Run the standard pipeline stages (same code) and analyse evidence for the top candidates.
2. Coverage per limitation = best evidence level across analysed candidates. A limitation is a
   *gap* when no candidate reaches PARTIAL_MATCH.
3. For each gap, dispatch follow-up retrieval with the same filters:
   - lexical query = limitation text + curated domain synonyms (listed in the response),
   - dense query = limitation text (local embeddings, if ready).
4. Citation/family expansion: examiner-cited documents of the top candidates that are in the
   corpus *and pass every filter* (including the prior-art cutoff) are added as candidates.
5. Evidence is computed for every new candidate. A gap is marked resolved only if re-analysed
   evidence from a new candidate reaches PARTIAL_MATCH or better for that limitation. Retrieval
   hits alone never resolve a gap.
6. All lists are fused again (RRF), reranked, and evidence is computed for every returned result,
   so iterative results have the same claim-chart completeness as standard results.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from typing import Any

from backend.app.retrieval.corpus_index import passes_filters
from backend.app.retrieval.engine import RetrievalEngine
from backend.app.retrieval.models import SUPPORT_ORDER
from backend.app.retrieval.pipeline import (
    SearchOutcome,
    SearchRequestSpec,
    SearchRun,
    apply_rerank,
    build_results,
    degraded_stages,
    evidence_for,
    execution_mode,
    fuse_lists,
    record_stage,
    stage_decompose,
    stage_dense,
    stage_evidence,
    stage_fuse,
    stage_lexical,
    stage_rerank,
)
from backend.app.retrieval.text import normalize

logger = logging.getLogger(__name__)

# Curated synonyms for the battery domain (IPC H01M). Used only to build follow-up *queries*;
# never to inflate evidence matching.
DOMAIN_SYNONYMS: dict[str, list[str]] = {
    "anode": ["negative electrode"],
    "negative electrode": ["anode"],
    "cathode": ["positive electrode"],
    "positive electrode": ["cathode"],
    "separator": ["porous membrane", "separator film"],
    "electrolyte solution": ["electrolytic solution", "non-aqueous electrolyte"],
    "electrolytic solution": ["electrolyte solution"],
    "binder": ["binding agent"],
    "conductive agent": ["conductive additive", "conductive material"],
    "conductive additive": ["conductive agent"],
    "current collector": ["collector foil", "metal foil"],
    "active material": ["active substance"],
    "active substance": ["active material"],
    "solid electrolyte": ["inorganic solid electrolyte", "sulfide solid electrolyte"],
    "lithium salt": ["electrolyte salt", "LiPF6"],
    "coating layer": ["coating", "surface layer"],
    "particle size": ["particle diameter", "D50"],
    "particle diameter": ["particle size", "D50"],
    "battery module": ["cell module"],
    "battery pack": ["cell pack"],
    "fluoroethylene carbonate": ["FEC"],
    "vinylene carbonate": ["VC"],
    "polyvinylidene fluoride": ["PVDF"],
    "carbon nanotube": ["CNT"],
}

RESOLVE_AT = SUPPORT_ORDER["PARTIAL_MATCH"]
FOLLOW_UP_K = 15
CITATION_SEEDS = 5


def expand_terms(text: str) -> list[str]:
    norm = normalize(text)
    out: list[str] = []
    for key, syns in DOMAIN_SYNONYMS.items():
        if key in norm:
            out.extend(s for s in syns if normalize(s) not in norm and s not in out)
    return out


@dataclass
class GapRecord:
    element_id: str
    limitation_text: str
    initial_best_level: str
    initial_best_doc: str | None
    is_gap: bool
    follow_up_query: str | None = None
    expansion_terms: list[str] = field(default_factory=list)
    follow_up_candidates: list[str] = field(default_factory=list)
    final_best_level: str = "NO_MATCH"
    final_best_doc: str | None = None
    resolution: str = "NOT_A_GAP"  # NOT_A_GAP | RESOLVED | IMPROVED_BUT_UNRESOLVED | UNRESOLVED


def _best_per_element(run: SearchRun, doc_ids: list[str]) -> dict[str, tuple[str, str | None]]:
    assert run.decomposition is not None
    best: dict[str, tuple[str, str | None]] = {el.element_id: ("NO_MATCH", None) for el in run.decomposition.elements}
    for doc_id in doc_ids:
        for ev in run.evidence.get(doc_id, []):
            cur_level, _ = best[ev.element_id]
            if SUPPORT_ORDER[ev.support_level] > SUPPORT_ORDER[cur_level]:
                best[ev.element_id] = (ev.support_level, doc_id)
    return best


def run_iterative_search(engine: RetrievalEngine, spec: SearchRequestSpec) -> tuple[SearchOutcome, dict[str, Any]]:
    if engine.snapshot is None:
        raise RuntimeError("corpus not loaded")
    t_start = time.perf_counter()
    run = SearchRun(spec=spec, snapshot=engine.snapshot)

    # 1. initial pass (identical stage functions to standard search)
    stage_decompose(run, engine)
    stage_lexical(run, engine)
    stage_dense(run, engine)
    stage_fuse(run, engine)
    stage_rerank(run, engine)
    stage_evidence(run, engine)
    assert run.decomposition is not None
    initial_set = list(dict.fromkeys(d for d in run.order[: min(engine.settings.EVIDENCE_CANDIDATES, spec.top_k)]))
    initial_best = _best_per_element(run, initial_set)

    gaps: list[GapRecord] = []
    for el in run.decomposition.elements:
        lvl, doc = initial_best[el.element_id]
        gaps.append(
            GapRecord(
                element_id=el.element_id,
                limitation_text=el.text,
                initial_best_level=lvl,
                initial_best_doc=doc,
                is_gap=SUPPORT_ORDER[lvl] < RESOLVE_AT,
                final_best_level=lvl,
                final_best_doc=doc,
            )
        )

    # 2-3. follow-up retrieval for gaps
    t0 = time.perf_counter()
    new_candidates: list[str] = []
    for g in gaps:
        if not g.is_gap:
            continue
        el = next(e for e in run.decomposition.elements if e.element_id == g.element_id)
        g.expansion_terms = expand_terms(el.text)
        g.follow_up_query = " ".join([el.text, *g.expansion_terms])
        lex = run.snapshot.lexical_search(g.follow_up_query, FOLLOW_UP_K, spec.filters)
        run.lists[f"follow_up:lexical:{el.element_id}"] = [d for d, _ in lex]
        found = [d for d, _ in lex]
        if engine.dense_ready:
            try:
                dhits = engine.dense.search_documents(el.text, run.snapshot, FOLLOW_UP_K, spec.filters)  # type: ignore[union-attr]
                run.lists[f"follow_up:dense:{el.element_id}"] = [d for d, _, _ in dhits]
                found += [d for d, _, _ in dhits]
            except Exception as exc:  # noqa: BLE001 - dense follow-up is optional; lexical follow-up still ran
                logger.warning("dense follow-up query failed", extra={"error": type(exc).__name__})
        g.follow_up_candidates = [d for d in dict.fromkeys(found) if d not in initial_set][:FOLLOW_UP_K]
        new_candidates += g.follow_up_candidates
    n_gaps = sum(g.is_gap for g in gaps)
    record_stage(
        run,
        "gap_follow_up",
        t0,
        "COMPLETED" if n_gaps else "SKIPPED",
        f"{n_gaps} gap(s) re-queried" if n_gaps else "no limitation below PARTIAL_MATCH",
        count=len(set(new_candidates)),
    )

    # 4. citation / family expansion, filtered exactly like retrieval
    t0 = time.perf_counter()
    cited: list[str] = []
    for doc_id in run.order[:CITATION_SEEDS]:
        for cid in run.snapshot.docs[doc_id].citation_ids:
            cdoc = run.snapshot.docs.get(cid)
            if cdoc and passes_filters(cdoc, spec.filters) and cid not in initial_set and cid not in cited:
                cited.append(cid)
    if cited:
        run.lists["citation:examiner"] = cited
        new_candidates += cited
    record_stage(
        run,
        "citation_expansion",
        t0,
        "COMPLETED",
        f"{len(cited)} examiner-cited document(s) in corpus",
        count=len(cited),
    )

    # 5. evidence for new candidates; gaps resolve only on re-analysed evidence
    t0 = time.perf_counter()
    new_unique = [d for d in dict.fromkeys(new_candidates) if d in run.snapshot.docs]
    if spec.remaining() > 0:
        evidence_for(run, engine, new_unique)
        record_stage(
            run, "gap_evidence", t0, "COMPLETED", "evidence re-analysed for follow-up candidates", count=len(new_unique)
        )
    else:
        record_stage(run, "gap_evidence", t0, "TIMED_OUT", "deadline exceeded; gaps left unresolved")
    for g in gaps:
        if not g.is_gap:
            continue
        best_lvl, best_doc = g.initial_best_level, g.initial_best_doc
        for doc_id in new_unique:
            for ev in run.evidence.get(doc_id, []):
                if ev.element_id == g.element_id and SUPPORT_ORDER[ev.support_level] > SUPPORT_ORDER[best_lvl]:
                    best_lvl, best_doc = ev.support_level, doc_id
        g.final_best_level, g.final_best_doc = best_lvl, best_doc
        if SUPPORT_ORDER[best_lvl] >= RESOLVE_AT:
            g.resolution = "RESOLVED"
        elif SUPPORT_ORDER[best_lvl] > SUPPORT_ORDER[g.initial_best_level]:
            g.resolution = "IMPROVED_BUT_UNRESOLVED"
        else:
            g.resolution = "UNRESOLVED"

    # 6. final fusion + rerank + evidence for all returned results
    run.fused, run.collapsed = fuse_lists(run.lists, run.snapshot, spec.filters, engine.settings.RRF_K)
    run.order = [c.doc_id for c in run.fused]
    record_stage(
        run,
        "fusion",
        time.perf_counter(),
        "COMPLETED",
        f"final RRF over {len(run.lists)} ranked lists",
        count=len(run.fused),
    )
    apply_rerank(run, engine, run.order[: engine.settings.RERANK_CANDIDATES])
    evidence_for(run, engine, run.order[: spec.top_k])

    details = {
        "gaps": [g.__dict__ for g in gaps],
        "gap_summary": {
            "limitations": len(gaps),
            "gaps_detected": n_gaps,
            "resolved": sum(g.resolution == "RESOLVED" for g in gaps),
            "improved_but_unresolved": sum(g.resolution == "IMPROVED_BUT_UNRESOLVED" for g in gaps),
            "unresolved": sum(g.resolution == "UNRESOLVED" for g in gaps),
            "resolution_rule": "a gap is resolved only when re-analysed evidence from a new candidate reaches PARTIAL_MATCH or better",
        },
        "citation_candidates": cited,
        "lists": sorted(run.lists),
    }
    outcome = SearchOutcome(
        run=run,
        results=build_results(run, spec.top_k),
        execution_mode=execution_mode(run),
        degraded=degraded_stages(run),
        total_ms=round((time.perf_counter() - t_start) * 1000, 2),
    )
    return outcome, details
