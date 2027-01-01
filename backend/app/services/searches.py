"""
Search execution, persistence and re-hydration.

* Searches run synchronously in FastAPI's worker threadpool (never on the event loop), bounded by
  a semaphore (``MAX_CONCURRENT_SEARCHES``); excess requests get 503 instead of queuing forever.
* Results are stored once: ranked documents (without evidence) on ``SearchExecution.results``
  and every limitation x document evidence cell as an ``EvidenceMapping`` row. Re-hydrated
  responses merge the two, so review decisions are always current.
* Ephemeral searches are never written; only an audit event with the claim's SHA-256 is kept.
"""

from __future__ import annotations

import datetime as dt
import threading
import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.api.schemas import (
    CorpusInfo,
    EvidenceRecordOut,
    EvidenceReviewOut,
    PrivacyOut,
    SearchResponse,
    SearchSummary,
)
from backend.app.db.models import EvidenceMapping, SearchExecution, utcnow
from backend.app.privacy.policy import PrivacyPolicy, claim_digest
from backend.app.retrieval.engine import ENGINE_VERSION, RetrievalEngine
from backend.app.retrieval.iterative import run_iterative_search
from backend.app.retrieval.models import DecomposedClaim, EvidenceItem, ResultDocument, SearchFilters, StageReport
from backend.app.retrieval.pipeline import SearchOutcome, SearchRequestSpec, run_standard_search


class SearchBusy(RuntimeError):
    pass


class SearchUnavailable(RuntimeError):
    pass


class SearchRunner:
    def __init__(self, engine: RetrievalEngine, max_concurrent: int, deadline_s: float) -> None:
        self.engine = engine
        self.sem = threading.BoundedSemaphore(max_concurrent)
        self.deadline_s = deadline_s
        self._graph: Any = None

    def graph(self) -> Any:
        if self._graph is None:
            from backend.app.retrieval.pipeline import build_standard_graph

            self._graph = build_standard_graph(self.engine)
        return self._graph

    def run(
        self, claim: str, filters: SearchFilters, policy: PrivacyPolicy, top_k: int, iterative: bool
    ) -> tuple[SearchOutcome, dict[str, Any] | None]:
        if self.engine.snapshot is None or len(self.engine.snapshot) == 0:
            raise SearchUnavailable("The patent corpus is not loaded")
        if not self.sem.acquire(timeout=5):
            raise SearchBusy("Too many searches are running; try again shortly")
        try:
            spec = SearchRequestSpec(
                claim=claim, filters=filters, policy=policy, top_k=top_k, deadline=time.monotonic() + self.deadline_s
            )
            if iterative:
                return run_iterative_search(self.engine, spec)
            return run_standard_search(self.engine, spec, self.graph()), None
        finally:
            self.sem.release()


def privacy_out(policy: PrivacyPolicy) -> PrivacyOut:
    return PrivacyOut(
        external_ai_allowed=policy.allow_external_ai,
        persisted=policy.persist,
        reasons=list(policy.reasons),
        external_calls_attempted=policy.external_call_count,
    )


def build_response(
    *,
    outcome: SearchOutcome,
    details: dict[str, Any] | None,
    policy: PrivacyPolicy,
    engine: RetrievalEngine,
    search_id: str | None,
    project_id: str | None,
    created_at: dt.datetime,
) -> SearchResponse:
    run = outcome.run
    assert run.decomposition is not None
    snap = run.snapshot
    return SearchResponse(
        search_id=search_id,
        persisted=search_id is not None,
        search_type="ITERATIVE" if details is not None else "STANDARD",
        status="PARTIAL" if outcome.degraded else "COMPLETED",
        execution_mode=outcome.execution_mode,
        degraded_stages=outcome.degraded,
        privacy=privacy_out(policy),
        decomposition=run.decomposition,
        stages=run.stages,
        results=outcome.results,
        total_ms=outcome.total_ms,
        corpus=CorpusInfo(
            documents=len(snap), fingerprint=snap.fingerprint, searchable_statuses=list(engine.searchable_statuses)
        ),
        project_id=project_id,
        created_at=created_at,
        iterative=details,
    )


def persist_search(
    db: Session,
    *,
    workspace_id: str,
    user_id: str,
    project_id: str | None,
    claim: str,
    filters: SearchFilters,
    top_k: int,
    policy: PrivacyPolicy,
    response: SearchResponse,
) -> SearchExecution:
    se = SearchExecution(
        workspace_id=workspace_id,
        user_id=user_id,
        project_id=project_id,
        search_type=response.search_type,
        status=response.status,
        execution_mode=response.execution_mode,
        confidential=not policy.allow_external_ai,
        raw_claim=claim,
        claim_sha256=claim_digest(claim),
        decomposition=response.decomposition.model_dump(),
        parameters={"filters": filters.model_dump(), "top_k": top_k, "privacy": response.privacy.model_dump()},
        stage_status={k: v.model_dump() for k, v in response.stages.items()},
        timings_ms={"total": response.total_ms},
        candidate_count=sum(1 for _ in response.results),
        result_count=len(response.results),
        results=[r.model_dump(exclude={"evidence"}) for r in response.results],
        iterative_details=response.iterative,
        corpus_fingerprint=response.corpus.fingerprint,
        engine_version=ENGINE_VERSION,
    )
    db.add(se)
    db.flush()
    for r in response.results:
        for ev in r.evidence:
            db.add(evidence_row(ev, workspace_id=workspace_id, search_id=se.id, doc_id=r.doc_id))
    return se


def evidence_row(ev: EvidenceItem, *, workspace_id: str, search_id: str, doc_id: str) -> EvidenceMapping:
    data = ev.model_dump()
    return EvidenceMapping(
        workspace_id=workspace_id,
        search_id=search_id,
        doc_id=doc_id,
        element_id=ev.element_id,
        limitation_text=ev.limitation_text,
        support_level=ev.support_level,
        analysis_method=ev.analysis_method,
        quote=ev.quote,
        quote_verified=ev.quote_verified,
        passage_id=ev.passage_id,
        section=ev.section,
        passage_number=ev.passage_number,
        char_start=ev.char_start,
        char_end=ev.char_end,
        document_sha256=ev.document_sha256,
        score=ev.score,
        matched_terms=ev.matched_terms,
        missing_terms=ev.missing_terms,
        numeric_checks=data["numeric_checks"],
        rationale=ev.rationale,
        provenance={"passage_label": ev.passage_label, "engine_version": ENGINE_VERSION},
    )


def evidence_item_from_row(em: EvidenceMapping) -> EvidenceItem:
    return EvidenceItem(
        element_id=em.element_id,
        limitation_text=em.limitation_text,
        support_level=em.support_level,  # type: ignore[arg-type]
        analysis_method=em.analysis_method,  # type: ignore[arg-type]
        quote=em.quote,
        quote_verified=em.quote_verified,
        passage_id=em.passage_id,
        section=em.section,  # type: ignore[arg-type]
        passage_number=em.passage_number,
        passage_label=(em.provenance or {}).get("passage_label"),
        char_start=em.char_start,
        char_end=em.char_end,
        document_sha256=em.document_sha256,
        score=em.score,
        matched_terms=em.matched_terms or [],
        missing_terms=em.missing_terms or [],
        numeric_checks=em.numeric_checks or [],
        rationale=em.rationale or "",
    )


def evidence_record_out(
    em: EvidenceMapping, publication_number: str | None = None, with_history: bool = False
) -> EvidenceRecordOut:
    item = evidence_item_from_row(em)
    return EvidenceRecordOut(
        **item.model_dump(),
        id=em.id,
        search_id=em.search_id,
        doc_id=em.doc_id,
        publication_number=publication_number,
        review_decision=em.review_decision,  # type: ignore[arg-type]
        review_notes=em.review_notes,
        reviewed_by_email=em.reviewed_by_email,
        reviewed_at=em.reviewed_at,
        history=[
            EvidenceReviewOut(
                decision=r.decision,
                previous_decision=r.previous_decision,
                notes=r.notes,
                reviewer_email=r.reviewer_email,
                created_at=r.created_at,
            )
            for r in em.reviews
        ]
        if with_history
        else [],
    )


def load_evidence(db: Session, search_id: str) -> list[EvidenceMapping]:
    return list(
        db.execute(
            select(EvidenceMapping)
            .where(EvidenceMapping.search_id == search_id)
            .order_by(EvidenceMapping.doc_id, EvidenceMapping.element_id)
        ).scalars()
    )


def stored_response(db: Session, se: SearchExecution, engine: RetrievalEngine) -> SearchResponse:
    ev_by_doc: dict[str, list[EvidenceItem]] = {}
    for em in load_evidence(db, se.id):
        ev_by_doc.setdefault(em.doc_id, []).append(evidence_item_from_row(em))
    results = []
    for r in se.results:
        ev = ev_by_doc.get(r["doc_id"], [])
        results.append(
            ResultDocument(
                **{
                    **r,
                    "evidence": ev,
                    "evidence_status": "ANALYZED" if ev else r.get("evidence_status", "NOT_ANALYZED"),
                }
            )
        )
    privacy = (se.parameters or {}).get("privacy") or {}
    return SearchResponse(
        search_id=se.id,
        persisted=True,
        search_type=se.search_type,  # type: ignore[arg-type]
        status=se.status,  # type: ignore[arg-type]
        execution_mode=se.execution_mode,  # type: ignore[arg-type]
        degraded_stages=sorted(
            k for k, v in (se.stage_status or {}).items() if v.get("status") in ("FAILED", "TIMED_OUT", "UNAVAILABLE")
        ),
        privacy=PrivacyOut(
            external_ai_allowed=privacy.get("external_ai_allowed", not se.confidential),
            persisted=True,
            reasons=privacy.get("reasons", []),
            external_calls_attempted=privacy.get("external_calls_attempted", 0),
        ),
        decomposition=DecomposedClaim(**se.decomposition),
        stages={k: StageReport(**v) for k, v in (se.stage_status or {}).items()},
        results=results,
        total_ms=float((se.timings_ms or {}).get("total", 0.0)),
        corpus=CorpusInfo(
            documents=0, fingerprint=se.corpus_fingerprint, searchable_statuses=list(engine.searchable_statuses)
        ),
        project_id=se.project_id,
        created_at=se.created_at,
        iterative=se.iterative_details,
    )


def summary(db: Session, se: SearchExecution, user_email: str | None) -> SearchSummary:
    cells = load_evidence(db, se.id)
    return SearchSummary(
        id=se.id,
        created_at=se.created_at,
        search_type=se.search_type,
        status=se.status,
        execution_mode=se.execution_mode,
        project_id=se.project_id,
        confidential=se.confidential,
        claim_preview=(se.raw_claim[:160] + ("…" if len(se.raw_claim) > 160 else "")),
        result_count=se.result_count,
        element_count=len((se.decomposition or {}).get("elements", [])),
        evidence_cells=len(cells),
        reviewed_cells=sum(1 for c in cells if c.review_decision != "UNREVIEWED"),
        user_email=user_email,
    )


def now() -> dt.datetime:
    return utcnow()
