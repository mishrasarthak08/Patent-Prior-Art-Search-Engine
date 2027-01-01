r"""
Standard prior-art search pipeline, orchestrated with LangGraph:

    decompose --> lexical --\
              \-> dense  ----> fuse --> rerank --> evidence

* decompose: rule-based (or verified LLM) limitation split with exact offsets; optional HyDE.
* lexical:   field-weighted BM25 for the whole claim and for each limitation.
* dense:     local embeddings + Qdrant for each limitation (HyDE text when available).
* fuse:      deterministic RRF over all ranked lists; family collapse.
* rerank:    limitation-wise cross-encoder over the top candidates.
* evidence:  limitation x candidate evidence with verified quotes for the top results.

Every stage writes a StageReport whose status is one of COMPLETED / SKIPPED / UNAVAILABLE /
FAILED / TIMED_OUT. A stage that did not run is never reported as COMPLETED, and the
``execution_mode`` is derived from what actually ran.

The stage functions are plain functions over a ``SearchRun`` so that iterative search reuses
exactly the same lexical, dense, fusion, rerank and evidence logic.
"""

from __future__ import annotations

import logging
import operator
import time
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Annotated, Any, TypedDict

from langgraph.graph import END, START, StateGraph

from backend.app.evidence.analyzer import analyze_element
from backend.app.privacy.policy import ExternalAIBlocked, PrivacyPolicy
from backend.app.providers.external import ProviderError
from backend.app.retrieval.corpus_index import CorpusSnapshot
from backend.app.retrieval.engine import RetrievalEngine
from backend.app.retrieval.fusion import FusedCandidate, collapse_families, reciprocal_rank_fusion
from backend.app.retrieval.models import (
    DecomposedClaim,
    EvidenceItem,
    ExecutionMode,
    ResultDocument,
    SearchFilters,
    StageReport,
)
from backend.app.retrieval.rerank import rerank_candidates

logger = logging.getLogger(__name__)


@dataclass
class SearchRequestSpec:
    claim: str
    filters: SearchFilters
    policy: PrivacyPolicy
    top_k: int = 10
    deadline: float = field(default_factory=lambda: time.monotonic() + 60.0)

    def remaining(self) -> float:
        return self.deadline - time.monotonic()


@dataclass
class SearchRun:
    """Mutable working state of one search (standard or iterative)."""

    spec: SearchRequestSpec
    snapshot: CorpusSnapshot
    decomposition: DecomposedClaim | None = None
    lists: dict[str, list[str]] = field(default_factory=dict)
    list_scores: dict[str, dict[str, float]] = field(default_factory=dict)
    dense_passages: dict[str, dict[str, float]] = field(default_factory=dict)  # element_id -> passage_id -> score
    fused: list[FusedCandidate] = field(default_factory=list)
    collapsed: dict[str, list[str]] = field(default_factory=dict)
    order: list[str] = field(default_factory=list)  # final ranked doc ids
    rerank_scores: dict[str, float] = field(default_factory=dict)
    evidence: dict[str, list[EvidenceItem]] = field(default_factory=dict)
    stages: dict[str, StageReport] = field(default_factory=dict)


def record_stage(run: SearchRun, name: str, t0: float, status: str, detail: str | None = None, **kw: Any) -> None:
    run.stages[name] = StageReport(
        status=status,  # type: ignore[arg-type]
        detail=detail,
        duration_ms=round((time.perf_counter() - t0) * 1000, 2),
        **kw,
    )


# ----------------------------------------------------------------------------------------------
# Stage functions (shared with iterative search)
# ----------------------------------------------------------------------------------------------


def stage_decompose(run: SearchRun, engine: RetrievalEngine) -> None:
    t0 = time.perf_counter()
    try:
        claim, provider, note = engine.claims.decompose(run.spec.claim, run.spec.policy)
    except ExternalAIBlocked as exc:  # defensive: decompose() checks the policy first
        claim, provider, note = None, "rule_based", str(exc)
    if claim is None:
        from backend.app.retrieval.query_understanding import rule_based_decompose

        claim = rule_based_decompose(run.spec.claim)
    run.decomposition = claim
    record_stage(run, "decomposition", t0, "COMPLETED", note, provider=provider, count=len(claim.elements))

    t1 = time.perf_counter()
    if engine.claims.gemini is None:
        record_stage(run, "hyde", t1, "SKIPPED", "no LLM configured; dense queries use the limitation text")
    elif not run.spec.policy.allow_external_ai:
        record_stage(run, "hyde", t1, "SKIPPED", "external AI blocked by privacy policy")
    elif engine.settings.EMBEDDING_PROVIDER == "none":
        record_stage(run, "hyde", t1, "SKIPPED", "dense retrieval disabled")
    else:
        made = 0
        for el in claim.elements:
            el.hyde_passage = engine.claims.hyde(el, run.spec.policy)
            made += 1 if el.hyde_passage else 0
        status = "COMPLETED" if made == len(claim.elements) else ("FAILED" if made == 0 else "COMPLETED")
        record_stage(
            run, "hyde", t1, status, f"{made}/{len(claim.elements)} hypothetical passages", provider="google-gemini"
        )


def lexical_lists(
    snapshot: CorpusSnapshot, claim: DecomposedClaim, filters: SearchFilters, k: int
) -> tuple[dict[str, list[str]], dict[str, dict[str, float]]]:
    lists: dict[str, list[str]] = {}
    scores: dict[str, dict[str, float]] = {}
    full = snapshot.lexical_search(claim.raw_claim, k, filters)
    lists["lexical:claim"] = [d for d, _ in full]
    scores["lexical:claim"] = dict(full)
    for el in claim.elements:
        hits = snapshot.lexical_search(el.text, k, filters)
        lists[f"lexical:{el.element_id}"] = [d for d, _ in hits]
        scores[f"lexical:{el.element_id}"] = dict(hits)
    return lists, scores


def stage_lexical(run: SearchRun, engine: RetrievalEngine) -> None:
    t0 = time.perf_counter()
    assert run.decomposition is not None
    try:
        lists, scores = lexical_lists(
            run.snapshot, run.decomposition, run.spec.filters, engine.settings.LEXICAL_CANDIDATES
        )
        run.lists.update(lists)
        run.list_scores.update(scores)
        record_stage(
            run,
            "lexical",
            t0,
            "COMPLETED",
            provider="bm25-field-weighted",
            count=len({d for v in lists.values() for d in v}),
        )
    except Exception as exc:
        logger.exception("lexical stage failed")
        record_stage(run, "lexical", t0, "FAILED", type(exc).__name__)


def dense_lists(
    engine: RetrievalEngine, snapshot: CorpusSnapshot, claim: DecomposedClaim, filters: SearchFilters, k: int
) -> tuple[dict[str, list[str]], dict[str, dict[str, float]], dict[str, dict[str, float]]]:
    assert engine.dense is not None
    lists: dict[str, list[str]] = {}
    scores: dict[str, dict[str, float]] = {}
    passages: dict[str, dict[str, float]] = {}
    for el in claim.elements:
        query = el.hyde_passage or el.text
        hits = engine.dense.search_passages(query, snapshot, limit=k * 6, filters=filters)
        best: dict[str, float] = {}
        for h in hits:
            if h.score > best.get(h.doc_id, float("-inf")):
                best[h.doc_id] = h.score
        ranked = sorted(best.items(), key=lambda x: (-x[1], x[0]))[:k]
        lists[f"dense:{el.element_id}"] = [d for d, _ in ranked]
        scores[f"dense:{el.element_id}"] = {d: round(s, 6) for d, s in ranked}
        passages[el.element_id] = {h.passage_id: h.score for h in hits}
    return lists, scores, passages


def stage_dense(run: SearchRun, engine: RetrievalEngine) -> None:
    t0 = time.perf_counter()
    assert run.decomposition is not None
    if engine.settings.EMBEDDING_PROVIDER == "none":
        record_stage(run, "dense", t0, "SKIPPED", "EMBEDDING_PROVIDER=none")
        return
    if not engine.dense_ready:
        detail = f"dense index {engine.dense_state}"
        if engine.dense and engine.dense.progress[1]:
            detail += f" ({engine.dense.progress[0]}/{engine.dense.progress[1]} passages)"
        record_stage(run, "dense", t0, "UNAVAILABLE", detail)
        return
    if run.spec.remaining() <= 0:
        record_stage(run, "dense", t0, "TIMED_OUT", "search deadline exceeded")
        return
    try:
        lists, scores, passages = dense_lists(
            engine, run.snapshot, run.decomposition, run.spec.filters, engine.settings.DENSE_CANDIDATES
        )
        run.lists.update(lists)
        run.list_scores.update(scores)
        run.dense_passages.update(passages)
        record_stage(
            run,
            "dense",
            t0,
            "COMPLETED",
            "local embeddings (no external calls)",
            provider=engine.settings.EMBEDDING_MODEL,
            count=len({d for v in lists.values() for d in v}),
        )
    except Exception as exc:
        logger.exception("dense stage failed")
        record_stage(run, "dense", t0, "FAILED", type(exc).__name__)


def fuse_lists(
    lists: dict[str, list[str]], snapshot: CorpusSnapshot, filters: SearchFilters, k_rrf: int
) -> tuple[list[FusedCandidate], dict[str, list[str]]]:
    fused = reciprocal_rank_fusion(lists, k=k_rrf)
    if filters.deduplicate_families:
        return collapse_families(fused, {d: snapshot.docs[d].family_id for d in snapshot.docs})
    return fused, {}


def stage_fuse(run: SearchRun, engine: RetrievalEngine) -> None:
    t0 = time.perf_counter()
    run.fused, run.collapsed = fuse_lists(run.lists, run.snapshot, run.spec.filters, engine.settings.RRF_K)
    run.order = [c.doc_id for c in run.fused]
    record_stage(
        run,
        "fusion",
        t0,
        "COMPLETED",
        f"RRF k={engine.settings.RRF_K} over {len(run.lists)} ranked lists",
        count=len(run.fused),
    )


def apply_rerank(run: SearchRun, engine: RetrievalEngine, doc_ids: Sequence[str]) -> None:
    """Reranks `doc_ids` (a prefix of run.order) in place. Records the 'rerank' stage."""
    t0 = time.perf_counter()
    provider = engine.settings.RERANKER_PROVIDER
    assert run.decomposition is not None
    if provider == "none":
        record_stage(run, "rerank", t0, "SKIPPED", "RERANKER_PROVIDER=none")
        return
    if not doc_ids:
        record_stage(run, "rerank", t0, "SKIPPED", "no candidates")
        return
    if run.spec.remaining() <= 0:
        record_stage(run, "rerank", t0, "TIMED_OUT", "search deadline exceeded; fused order kept")
        return
    note = None
    if provider == "cohere" and (engine.cohere is None or not run.spec.policy.allow_external_ai):
        note = (
            "Cohere blocked by privacy policy; local cross-encoder used"
            if engine.cohere is not None
            else "Cohere not configured; local cross-encoder used"
        )
        provider = "local"
    # Scores depend only on (limitations, document), so documents scored earlier in this run
    # (e.g. in the first pass of an iterative search) are not sent to the model again.
    todo = [d for d in doc_ids if d not in run.rerank_scores]
    try:
        outcome = rerank_candidates(
            elements=run.decomposition.elements,
            doc_ids=todo,
            snapshot=run.snapshot,
            policy=run.spec.policy,
            local=engine.local_reranker,
            cohere=engine.cohere,
            provider=provider,
        )
    except (ProviderError, RuntimeError, ExternalAIBlocked) as exc:
        record_stage(run, "rerank", t0, "FAILED", f"{exc}; fused order kept")
        return
    except Exception as exc:  # model download/ONNX errors
        logger.exception("rerank failed")
        record_stage(run, "rerank", t0, "FAILED", f"{type(exc).__name__}; fused order kept")
        return
    run.rerank_scores.update(outcome.scores)
    pos = {d: i for i, d in enumerate(run.order)}
    head = sorted(doc_ids, key=lambda d: (-run.rerank_scores.get(d, 0.0), pos[d]))
    head_set = set(doc_ids)
    tail = [d for d in run.order if d not in head_set]
    run.order = head + tail
    label = "cohere-rerank" if provider == "cohere" else (engine.settings.RERANKER_MODEL + " (local)")
    record_stage(run, "rerank", t0, "COMPLETED", note, provider=label, count=len(doc_ids))


def stage_rerank(run: SearchRun, engine: RetrievalEngine) -> None:
    apply_rerank(run, engine, run.order[: engine.settings.RERANK_CANDIDATES])


def evidence_for(run: SearchRun, engine: RetrievalEngine, doc_ids: Sequence[str]) -> None:
    """Computes evidence for each doc in doc_ids that has none yet (same code for every workflow)."""
    assert run.decomposition is not None
    todo = [d for d in doc_ids if d not in run.evidence]
    if not todo:
        return
    localisation: dict[str, dict[str, float]] = {}
    if engine.dense_ready:
        for el in run.decomposition.elements:
            try:
                hits = engine.dense.search_passages(  # type: ignore[union-attr]
                    el.text, run.snapshot, limit=60 * len(todo), filters=None, doc_ids=list(todo)
                )
                localisation[el.element_id] = {h.passage_id: h.score for h in hits}
            except Exception:
                logger.warning("dense passage localisation unavailable", exc_info=True)
                localisation = {}
                break
    for doc_id in todo:
        doc = run.snapshot.docs[doc_id]
        run.evidence[doc_id] = [
            analyze_element(el, doc, run.snapshot, localisation.get(el.element_id) or None)
            for el in run.decomposition.elements
        ]


def stage_evidence(run: SearchRun, engine: RetrievalEngine) -> None:
    t0 = time.perf_counter()
    targets = run.order[: min(engine.settings.EVIDENCE_CANDIDATES, run.spec.top_k)]
    if run.spec.remaining() <= 0:
        record_stage(run, "evidence", t0, "TIMED_OUT", "search deadline exceeded; evidence not analysed")
        return
    try:
        evidence_for(run, engine, targets)
        method = "lexical coverage + local dense passage localisation" if engine.dense_ready else "lexical coverage"
        record_stage(run, "evidence", t0, "COMPLETED", method, count=len(targets))
    except Exception as exc:
        logger.exception("evidence stage failed")
        record_stage(run, "evidence", t0, "FAILED", type(exc).__name__)


def execution_mode(run: SearchRun) -> ExecutionMode:
    dense = run.stages.get("dense")
    rerank = run.stages.get("rerank")
    hybrid = bool(dense and dense.status == "COMPLETED")
    reranked = bool(rerank and rerank.status == "COMPLETED")
    if hybrid and reranked:
        return "HYBRID_RERANKED"
    if hybrid:
        return "HYBRID"
    if reranked:
        return "LEXICAL_RERANKED"
    return "LEXICAL_ONLY"


def degraded_stages(run: SearchRun) -> list[str]:
    return sorted(n for n, s in run.stages.items() if s.status in ("FAILED", "TIMED_OUT", "UNAVAILABLE"))


def build_results(run: SearchRun, limit: int) -> list[ResultDocument]:
    out: list[ResultDocument] = []
    fused_by_id = {c.doc_id: c for c in run.fused}
    for rank, doc_id in enumerate(run.order[:limit], start=1):
        d = run.snapshot.docs[doc_id]
        fc = fused_by_id.get(doc_id)
        contributions = fc.contributions if fc else {}
        scores: dict[str, float] = {}
        if fc:
            scores["rrf"] = fc.rrf_score
        if doc_id in run.rerank_scores:
            scores["rerank"] = run.rerank_scores[doc_id]
        for name, lst_scores in run.list_scores.items():
            if name.endswith(":claim") and doc_id in lst_scores:
                scores["bm25_claim"] = lst_scores[doc_id]
        sources = sorted({name.split(":")[0] for name in contributions})
        hits = sorted({name.split(":")[1] for name in contributions if not name.endswith(":claim")})
        snippet = (d.abstract or next((p.text for p in d.passages if p.section == "CLAIM"), "") or "")[:400]
        ev = run.evidence.get(doc_id)
        out.append(
            ResultDocument(
                doc_id=doc_id,
                publication_number=d.publication_number,
                title=d.title,
                applicants=d.applicants,
                publication_date=d.publication_date,
                priority_date=d.priority_date,
                country=d.country,
                classification_codes=d.classification_codes,
                family_id=d.family_id,
                family_members_collapsed=run.collapsed.get(doc_id, []),
                verification_status=d.verification_status,
                source_url=d.source_url,
                snippet=snippet,
                rank=rank,
                retrieval_sources=sources
                + ([s for s in ("citation", "follow_up") if any(n.startswith(s) for n in contributions)]),
                scores=scores,
                element_hits=hits,
                evidence=ev or [],
                evidence_status="ANALYZED" if ev is not None else "NOT_ANALYZED",
            )
        )
    return out


# ----------------------------------------------------------------------------------------------
# LangGraph orchestration of the standard pipeline
# ----------------------------------------------------------------------------------------------


class _GraphState(TypedDict):
    run: SearchRun
    done: Annotated[list[str], operator.add]


def build_standard_graph(engine: RetrievalEngine) -> Any:
    def node(fn: Any, name: str) -> Any:
        def _inner(state: _GraphState) -> dict[str, Any]:
            fn(state["run"], engine)
            return {"done": [name]}

        return _inner

    g = StateGraph(_GraphState)
    g.add_node("decompose", node(stage_decompose, "decompose"))
    g.add_node("lexical", node(stage_lexical, "lexical"))
    g.add_node("dense", node(stage_dense, "dense"))
    g.add_node("fuse", node(stage_fuse, "fuse"))
    g.add_node("rerank", node(stage_rerank, "rerank"))
    g.add_node("evidence", node(stage_evidence, "evidence"))
    g.add_edge(START, "decompose")
    g.add_edge("decompose", "lexical")
    g.add_edge("decompose", "dense")
    g.add_edge(["lexical", "dense"], "fuse")  # join: waits for both branches
    g.add_edge("fuse", "rerank")
    g.add_edge("rerank", "evidence")
    g.add_edge("evidence", END)
    return g.compile()


@dataclass
class SearchOutcome:
    run: SearchRun
    results: list[ResultDocument]
    execution_mode: ExecutionMode
    degraded: list[str]
    total_ms: float


def run_standard_search(engine: RetrievalEngine, spec: SearchRequestSpec, graph: Any | None = None) -> SearchOutcome:
    if engine.snapshot is None:
        raise RuntimeError("corpus not loaded")
    t0 = time.perf_counter()
    run = SearchRun(spec=spec, snapshot=engine.snapshot)
    (graph or build_standard_graph(engine)).invoke({"run": run, "done": []})
    return SearchOutcome(
        run=run,
        results=build_results(run, spec.top_k),
        execution_mode=execution_mode(run),
        degraded=degraded_stages(run),
        total_ms=round((time.perf_counter() - t0) * 1000, 2),
    )
