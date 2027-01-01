"""Search, iterative search, multi-claim charts, search history, evidence review and exports."""

from __future__ import annotations

import datetime as dt
import time

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from backend.app.api.deps import (
    WorkspaceContext,
    accessible_matter_ids,
    audit,
    check_record_matter,
    get_matter,
    request_policy,
    require_role,
    workspace_context,
)
from backend.app.api.schemas import (
    AnnotateRequest,
    AnnotationOut,
    ClaimMapOut,
    EvidenceRecordOut,
    MultiClaimMapRequest,
    MultiClaimMapResponse,
    ReviewRequest,
    SearchDetail,
    SearchRequest,
    SearchResponse,
    SearchSummary,
)
from backend.app.db.models import (
    Annotation,
    EvidenceMapping,
    EvidenceReview,
    PatentDocument,
    SearchExecution,
    User,
    utcnow,
)
from backend.app.privacy.policy import claim_digest
from backend.app.rate_limit import limiter, search_limit
from backend.app.retrieval.engine import RetrievalEngine
from backend.app.retrieval.models import SearchFilters
from backend.app.retrieval.pipeline import (
    SearchOutcome,
    SearchRequestSpec,
    SearchRun,
    build_results,
    evidence_for,
    record_stage,
    stage_decompose,
)
from backend.app.services import exports
from backend.app.services.searches import (
    SearchBusy,
    SearchRunner,
    SearchUnavailable,
    build_response,
    evidence_record_out,
    load_evidence,
    persist_search,
    privacy_out,
    stored_response,
    summary,
)

router = APIRouter(prefix="/api/v1", tags=["search"])


def _engine(request: Request) -> RetrievalEngine:
    return request.app.state.engine


def _runner(request: Request) -> SearchRunner:
    return request.app.state.search_runner


def _check_claim(request: Request, claim: str) -> str:
    claim = claim.strip()
    limit = request.app.state.settings.MAX_CLAIM_CHARS
    if len(claim) > limit:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, f"Claim text exceeds {limit} characters")
    return claim


def _run(request: Request, body: SearchRequest, ctx: WorkspaceContext, iterative: bool) -> SearchResponse:
    claim = _check_claim(request, body.claim)
    project = get_matter(ctx, body.project_id) if body.project_id else None
    if project is not None and project.status == "CLOSED":
        raise HTTPException(status.HTTP_409_CONFLICT, "This matter is closed")
    policy = request_policy(request, request.app.state.settings, project, body.ephemeral)
    try:
        outcome, details = _runner(request).run(claim, body.filters, policy, body.top_k, iterative)
    except SearchBusy as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc), headers={"Retry-After": "5"}) from exc
    except SearchUnavailable as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc
    response = build_response(
        outcome=outcome,
        details=details,
        policy=policy,
        engine=_engine(request),
        search_id=None,
        project_id=body.project_id,
        created_at=utcnow(),
    )
    search_id = None
    if policy.persist:
        se = persist_search(
            ctx.db,
            workspace_id=ctx.workspace_id,
            user_id=ctx.user.id,
            project_id=body.project_id,
            claim=claim,
            filters=body.filters,
            top_k=body.top_k,
            policy=policy,
            response=response,
        )
        search_id = se.id
        response.search_id = se.id
        response.persisted = True
        response.created_at = se.created_at
    audit(
        ctx.db,
        action="search.iterative" if iterative else "search.standard",
        resource_type="search",
        resource_id=search_id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={
            "claim_sha256": claim_digest(claim),
            "persisted": policy.persist,
            "external_ai_allowed": policy.allow_external_ai,
            "external_calls": policy.external_call_count,
            "execution_mode": response.execution_mode,
            "project_id": body.project_id,
        },
    )
    ctx.db.commit()
    return response


@router.post("/search", response_model=SearchResponse)
@limiter.limit(search_limit)
def search(
    request: Request, body: SearchRequest, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> SearchResponse:
    return _run(request, body, ctx, iterative=False)


@router.post("/search/iterative", response_model=SearchResponse)
@limiter.limit(search_limit)
def search_iterative(
    request: Request, body: SearchRequest, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> SearchResponse:
    return _run(request, body, ctx, iterative=True)


@router.post("/claim-map", response_model=MultiClaimMapResponse)
@limiter.limit(search_limit)
def claim_map(
    request: Request, body: MultiClaimMapRequest, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> MultiClaimMapResponse:
    """
    Charts one or more claims against documents the user chose (no retrieval). Unknown or
    non-searchable document ids are rejected, never substituted.
    """
    engine = _engine(request)
    snap = engine.snapshot
    if snap is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The patent corpus is not loaded")
    doc_ids = list(dict.fromkeys(d.strip() for d in body.doc_ids))
    unknown = [d for d in doc_ids if d not in snap.docs]
    if unknown:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, {"message": "Unknown document ids", "doc_ids": unknown}
        )
    project = get_matter(ctx, body.project_id) if body.project_id else None
    policy = request_policy(request, request.app.state.settings, project, body.ephemeral)
    out: list[ClaimMapOut] = []
    settings = request.app.state.settings
    for i, raw in enumerate(body.claims):
        claim = _check_claim(request, raw)
        if len(claim) < 10:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"Claim {i + 1} is too short")
        spec = SearchRequestSpec(
            claim=claim,
            filters=SearchFilters(deduplicate_families=False),
            policy=policy,
            top_k=len(doc_ids),
            deadline=time.monotonic() + settings.SEARCH_DEADLINE_S,
        )
        run = SearchRun(spec=spec, snapshot=snap)
        stage_decompose(run, engine)
        run.order = doc_ids
        t0 = time.perf_counter()
        evidence_for(run, engine, doc_ids)
        record_stage(run, "evidence", t0, "COMPLETED", "user-selected documents", count=len(doc_ids))
        outcome = SearchOutcome(
            run=run, results=build_results(run, len(doc_ids)), execution_mode="LEXICAL_ONLY", degraded=[], total_ms=0.0
        )
        resp = build_response(
            outcome=outcome,
            details=None,
            policy=policy,
            engine=engine,
            search_id=None,
            project_id=body.project_id,
            created_at=utcnow(),
        )
        resp.search_type = "CLAIM_MAP"
        search_id = None
        if policy.persist:
            se = persist_search(
                ctx.db,
                workspace_id=ctx.workspace_id,
                user_id=ctx.user.id,
                project_id=body.project_id,
                claim=claim,
                filters=spec.filters,
                top_k=len(doc_ids),
                policy=policy,
                response=resp,
            )
            search_id = se.id
        assert run.decomposition is not None
        out.append(
            ClaimMapOut(
                claim_index=i,
                search_id=search_id,
                decomposition=run.decomposition,
                stages=run.stages,
                documents=resp.results,
            )
        )
    audit(
        ctx.db,
        action="search.claim_map",
        resource_type="search",
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={
            "claims": len(body.claims),
            "documents": len(doc_ids),
            "persisted": policy.persist,
            "claim_sha256": [claim_digest(c.strip()) for c in body.claims],
        },
    )
    ctx.db.commit()
    return MultiClaimMapResponse(persisted=policy.persist, privacy=privacy_out(policy), claims=out)


# ---------------------------------------------------------------------------------------------
# History
# ---------------------------------------------------------------------------------------------


def _get_search(ctx: WorkspaceContext, search_id: str) -> SearchExecution:
    se = ctx.db.get(SearchExecution, search_id)
    if se is None or se.workspace_id != ctx.workspace_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Search not found")
    check_record_matter(ctx, se.project_id)
    return se


def _emails(ctx: WorkspaceContext, user_ids: set[str | None]) -> dict[str, str]:
    ids = [u for u in user_ids if u]
    if not ids:
        return {}
    return dict(ctx.db.execute(select(User.id, User.email).where(User.id.in_(ids))).all())


@router.get("/searches", response_model=list[SearchSummary])
def list_searches(
    ctx: WorkspaceContext = Depends(workspace_context),
    project_id: str | None = Query(default=None),
    search_type: str | None = Query(default=None, pattern="^(STANDARD|ITERATIVE|CLAIM_MAP)$"),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[SearchSummary]:
    _, readable = accessible_matter_ids(ctx)
    q = select(SearchExecution).where(SearchExecution.workspace_id == ctx.workspace_id)
    if project_id:
        get_matter(ctx, project_id)
        q = q.where(SearchExecution.project_id == project_id)
    if search_type:
        q = q.where(SearchExecution.search_type == search_type)
    rows = [
        se
        for se in ctx.db.execute(q.order_by(SearchExecution.created_at.desc()).limit(limit * 2)).scalars()
        if se.project_id is None or se.project_id in readable
    ][:limit]
    emails = _emails(ctx, {se.user_id for se in rows})
    return [summary(ctx.db, se, emails.get(se.user_id or "")) for se in rows]


@router.get("/searches/{search_id}", response_model=SearchDetail)
def get_search(request: Request, search_id: str, ctx: WorkspaceContext = Depends(workspace_context)) -> SearchDetail:
    se = _get_search(ctx, search_id)
    emails = _emails(ctx, {se.user_id})
    pubs = dict(
        ctx.db.execute(
            select(PatentDocument.id, PatentDocument.publication_number).where(
                PatentDocument.id.in_([r["doc_id"] for r in se.results])
            )
        ).all()
    )
    cells = (
        ctx.db.execute(
            select(EvidenceMapping)
            .options(selectinload(EvidenceMapping.reviews))
            .where(EvidenceMapping.search_id == se.id)
            .order_by(EvidenceMapping.doc_id, EvidenceMapping.element_id)
        )
        .scalars()
        .all()
    )
    annotations = ctx.db.execute(select(Annotation).where(Annotation.search_id == se.id)).scalars().all()
    return SearchDetail(
        summary=summary(ctx.db, se, emails.get(se.user_id or "")),
        response=stored_response(ctx.db, se, _engine(request)),
        annotations=[AnnotationOut.model_validate(a) for a in annotations],
        evidence=[evidence_record_out(c, pubs.get(c.doc_id), with_history=True) for c in cells],
    )


@router.delete("/searches/{search_id}", status_code=204)
def delete_search(
    request: Request, search_id: str, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> None:
    se = _get_search(ctx, search_id)
    if se.user_id != ctx.user.id and not ctx.has("ADMIN"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the author or a workspace admin can delete a search")
    ctx.db.delete(se)
    audit(
        ctx.db,
        action="search.deleted",
        resource_type="search",
        resource_id=search_id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
    )
    ctx.db.commit()


@router.post("/searches/{search_id}/annotate", response_model=AnnotationOut)
def annotate(
    request: Request, search_id: str, body: AnnotateRequest, ctx: WorkspaceContext = Depends(require_role("REVIEWER"))
) -> AnnotationOut:
    se = _get_search(ctx, search_id)
    if body.doc_id not in {r["doc_id"] for r in se.results}:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "The document is not a result of this search")
    an = ctx.db.execute(
        select(Annotation).where(Annotation.search_id == se.id, Annotation.doc_id == body.doc_id)
    ).scalar_one_or_none()
    if an is None:
        an = Annotation(workspace_id=ctx.workspace_id, search_id=se.id, doc_id=body.doc_id)
        ctx.db.add(an)
    an.relevance = body.relevance
    an.notes = body.notes
    an.user_id = ctx.user.id
    an.user_email = ctx.user.email
    an.updated_at = utcnow()
    audit(
        ctx.db,
        action="search.annotated",
        resource_type="search",
        resource_id=se.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"doc_id": body.doc_id, "relevance": body.relevance},
    )
    ctx.db.commit()
    return AnnotationOut.model_validate(an)


# ---------------------------------------------------------------------------------------------
# Evidence ledger and review
# ---------------------------------------------------------------------------------------------


@router.get("/evidence", response_model=list[EvidenceRecordOut])
def evidence_ledger(
    ctx: WorkspaceContext = Depends(workspace_context),
    search_id: str | None = Query(default=None),
    doc_id: str | None = Query(default=None),
    project_id: str | None = Query(default=None),
    support_level: str | None = Query(
        default=None, pattern="^(STRONG_MATCH|PARTIAL_MATCH|WEAK_MATCH|CONFLICT|NO_MATCH|UNAVAILABLE)$"
    ),
    review_decision: str | None = Query(
        default=None, pattern="^(UNREVIEWED|ACCEPTED|PARTIAL|REJECTED|NEEDS_FOLLOW_UP)$"
    ),
    limit: int = Query(default=200, ge=1, le=1000),
) -> list[EvidenceRecordOut]:
    _, readable = accessible_matter_ids(ctx)
    q = (
        select(EvidenceMapping, SearchExecution.project_id)
        .join(SearchExecution, SearchExecution.id == EvidenceMapping.search_id)
        .where(EvidenceMapping.workspace_id == ctx.workspace_id)
    )
    if search_id:
        _get_search(ctx, search_id)
        q = q.where(EvidenceMapping.search_id == search_id)
    if project_id:
        get_matter(ctx, project_id)
        q = q.where(SearchExecution.project_id == project_id)
    if doc_id:
        q = q.where(EvidenceMapping.doc_id == doc_id)
    if support_level:
        q = q.where(EvidenceMapping.support_level == support_level)
    if review_decision:
        q = q.where(EvidenceMapping.review_decision == review_decision)
    rows = ctx.db.execute(q.order_by(EvidenceMapping.created_at.desc()).limit(limit)).all()
    cells = [em for em, pid in rows if pid is None or pid in readable]
    pubs = dict(
        ctx.db.execute(
            select(PatentDocument.id, PatentDocument.publication_number).where(
                PatentDocument.id.in_({c.doc_id for c in cells})
            )
        ).all()
    )
    return [evidence_record_out(c, pubs.get(c.doc_id)) for c in cells]


@router.post("/evidence/{evidence_id}/review", response_model=EvidenceRecordOut)
def review_evidence(
    request: Request, evidence_id: str, body: ReviewRequest, ctx: WorkspaceContext = Depends(require_role("REVIEWER"))
) -> EvidenceRecordOut:
    em = ctx.db.get(EvidenceMapping, evidence_id)
    if em is None or em.workspace_id != ctx.workspace_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Evidence not found")
    se = ctx.db.get(SearchExecution, em.search_id)
    assert se is not None
    check_record_matter(ctx, se.project_id)
    ctx.db.add(
        EvidenceReview(
            workspace_id=ctx.workspace_id,
            evidence_id=em.id,
            decision=body.decision,
            previous_decision=em.review_decision,
            notes=body.notes,
            reviewer_user_id=ctx.user.id,
            reviewer_email=ctx.user.email,
        )
    )
    em.review_decision = body.decision
    em.review_notes = body.notes
    em.reviewed_by_user_id = ctx.user.id
    em.reviewed_by_email = ctx.user.email
    em.reviewed_at = utcnow()
    audit(
        ctx.db,
        action="evidence.reviewed",
        resource_type="evidence",
        resource_id=em.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"decision": body.decision, "search_id": em.search_id},
    )
    ctx.db.commit()
    ctx.db.refresh(em)
    pub = ctx.db.get(PatentDocument, em.doc_id)
    return evidence_record_out(em, pub.publication_number if pub else None, with_history=True)


# ---------------------------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------------------------


@router.get("/searches/{search_id}/export")
def export_search(
    request: Request,
    search_id: str,
    format: exports.ExportFormat = Query(default="html"),
    doc_ids: str | None = Query(
        default=None, max_length=4000, description="Comma-separated selection; default all results"
    ),
    exclude_rejected: bool = Query(default=False),
    only_relevant: bool = Query(
        default=False, description="Only documents a reviewer marked relevant or partially relevant"
    ),
    ctx: WorkspaceContext = Depends(workspace_context),
) -> Response:
    se = _get_search(ctx, search_id)
    selection = [d for d in (doc_ids.split(",") if doc_ids else []) if d]
    result_ids = [r["doc_id"] for r in se.results]
    unknown = [d for d in selection if d not in result_ids]
    if unknown:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, {"message": "Not results of this search", "doc_ids": unknown}
        )
    annotations = {
        a.doc_id: a for a in ctx.db.execute(select(Annotation).where(Annotation.search_id == se.id)).scalars()
    }
    cells_by_doc: dict[str, list[EvidenceMapping]] = {}
    for c in load_evidence(ctx.db, se.id):
        cells_by_doc.setdefault(c.doc_id, []).append(c)
    docs: list[exports.ExportDoc] = []
    for r in se.results:
        if selection and r["doc_id"] not in selection:
            continue
        an = annotations.get(r["doc_id"])
        relevance = an.relevance if an else "UNREVIEWED"
        if only_relevant and relevance not in ("RELEVANT", "PARTIALLY_RELEVANT"):
            continue
        cells = [
            exports.ExportCell(
                element_id=c.element_id,
                limitation_text=c.limitation_text,
                support_level=c.support_level,
                quote=c.quote,
                quote_verified=c.quote_verified,
                passage_label=(c.provenance or {}).get("passage_label"),
                char_start=c.char_start,
                char_end=c.char_end,
                rationale=c.rationale or "",
                review_decision=c.review_decision,
                review_notes=c.review_notes,
                reviewed_by=c.reviewed_by_email,
                reviewed_at=exports.iso(c.reviewed_at),
            )
            for c in cells_by_doc.get(r["doc_id"], [])
            if not (exclude_rejected and c.review_decision == "REJECTED")
        ]
        docs.append(
            exports.ExportDoc(
                rank=r["rank"],
                doc_id=r["doc_id"],
                publication_number=r["publication_number"],
                title=r["title"],
                applicants=r.get("applicants", []),
                publication_date=r.get("publication_date"),
                priority_date=r.get("priority_date"),
                source_url=r.get("source_url"),
                verification_status=r["verification_status"],
                relevance=relevance,
                annotation_notes=an.notes if an else None,
                cells=cells,
            )
        )
    bundle = exports.ExportBundle(
        search_id=se.id,
        created_at=se.created_at.isoformat(),
        exported_at=dt.datetime.now(dt.UTC).isoformat(),
        exported_by=ctx.user.email,
        search_type=se.search_type,
        execution_mode=se.execution_mode,
        claim=se.raw_claim,
        elements=[
            {"element_id": e["element_id"], "text": e["text"]} for e in (se.decomposition or {}).get("elements", [])
        ],
        filters=(se.parameters or {}).get("filters", {}),
        corpus_fingerprint=se.corpus_fingerprint,
        documents=docs,
    )
    body, mime = exports.render(bundle, format)
    audit(
        ctx.db,
        action="search.exported",
        resource_type="search",
        resource_id=se.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"format": format, "documents": len(docs)},
    )
    ctx.db.commit()
    ext = {"md": "md", "html": "html", "csv": "csv", "json": "json"}[format]
    return Response(
        content=body,
        media_type=f"{mime}; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="claim-chart-{se.id[:8]}.{ext}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )
