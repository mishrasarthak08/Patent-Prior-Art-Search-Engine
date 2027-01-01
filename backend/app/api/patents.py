"""Patent documents, corpus exploration, comparison, citation graph, coverage and saved documents."""

from __future__ import annotations

import json
from collections import Counter
from itertools import combinations
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.api.deps import (
    WorkspaceContext,
    accessible_matter_ids,
    audit,
    current_user,
    get_db,
    get_matter,
    require_role,
    workspace_context,
)
from backend.app.api.schemas import (
    CitationOut,
    CompareRequest,
    CompareResponse,
    CoverageOut,
    DocumentDetail,
    DocumentSummary,
    ExploreResponse,
    GraphEdge,
    GraphNode,
    GraphOut,
    PassageOut,
    SavedDocumentCreate,
    SavedDocumentOut,
)
from backend.app.db.models import PatentDocument, PatentPassage, SavedDocument, User
from backend.app.retrieval.corpus_index import DocRecord
from backend.app.retrieval.engine import RetrievalEngine
from backend.app.retrieval.models import SearchFilters
from backend.app.retrieval.text import content_terms

router = APIRouter(prefix="/api/v1", tags=["patents"])


def _engine(request: Request) -> RetrievalEngine:
    return request.app.state.engine


def _servable(request: Request) -> tuple[str, ...]:
    return _engine(request).searchable_statuses


def summary_from_row(d: PatentDocument, with_abstract: bool = False) -> DocumentSummary:
    return DocumentSummary(
        doc_id=d.id,
        publication_number=d.publication_number,
        title=d.title,
        applicants=list(d.applicants or []),
        publication_date=d.publication_date,
        priority_date=d.priority_date,
        country=d.country,
        kind=d.kind,
        classification_codes=list(d.classification_codes or []),
        verification_status=d.verification_status,
        source_url=d.source_url,
        abstract=d.abstract if with_abstract else None,
    )


def summary_from_record(d: DocRecord, with_abstract: bool = False) -> DocumentSummary:
    return DocumentSummary(
        doc_id=d.id,
        publication_number=d.publication_number,
        title=d.title,
        applicants=d.applicants,
        publication_date=d.publication_date,
        priority_date=d.priority_date,
        country=d.country,
        kind=d.kind,
        classification_codes=d.classification_codes,
        verification_status=d.verification_status,
        source_url=d.source_url,
        abstract=d.abstract if with_abstract else None,
    )


def _load_doc(request: Request, db: Session, doc_id: str) -> PatentDocument:
    doc = db.execute(
        select(PatentDocument).options(selectinload(PatentDocument.passages)).where(PatentDocument.id == doc_id)
    ).scalar_one_or_none()
    if doc is None or doc.verification_status not in _servable(request):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found in the searchable corpus")
    return doc


@router.get("/documents/{doc_id}", response_model=DocumentDetail)
def get_document(
    request: Request, doc_id: str, _: User = Depends(current_user), db: Session = Depends(get_db)
) -> DocumentDetail:
    doc = _load_doc(request, db, doc_id)
    snap = _engine(request).snapshot
    in_corpus = set(snap.docs) if snap else set()
    titles = {d.id: d.title for d in snap.docs.values()} if snap else {}
    cited_by = []
    if snap:
        cited_by = [summary_from_record(d) for d in snap.docs.values() if doc.id in d.citation_ids]
        cited_by.sort(key=lambda s: (s.publication_date or "", s.doc_id))
    return DocumentDetail(
        **summary_from_row(doc, with_abstract=True).model_dump(),
        inventors=list(doc.inventors or []),
        filing_date=doc.filing_date,
        first_publication_date=doc.first_publication_date,
        application_number=doc.application_number,
        family_id=doc.family_id,
        language=doc.language,
        classification_scheme=doc.classification_scheme,
        source_name=doc.source_name,
        retrieved_at=doc.retrieved_at,
        content_sha256=doc.content_sha256,
        source_sha256=doc.source_sha256,
        parser_version=doc.parser_version,
        version=doc.version,
        passages=[
            PassageOut(id=p.id, section=p.section, number=p.number, label=p.label, heading=p.heading, text=p.text)
            for p in doc.passages
        ],
        citations=[
            CitationOut(
                id=c.get("id"),
                raw=c.get("raw", ""),
                category=c.get("category"),
                source=c.get("source", "unknown"),
                passages=c.get("passages"),
                in_corpus=bool(c.get("id") and c["id"] in in_corpus),
                title=titles.get(c.get("id") or ""),
            )
            for c in (doc.citations or [])
        ],
        cited_by=cited_by,
    )


@router.get("/patents/explore", response_model=ExploreResponse)
def explore(
    request: Request,
    _: User = Depends(current_user),
    q: str | None = Query(default=None, max_length=500),
    classification: str | None = Query(default=None, max_length=200, description="Comma-separated IPC prefixes"),
    applicant: str | None = Query(default=None, max_length=200),
    published_from: str | None = Query(default=None),
    published_to: str | None = Query(default=None),
    page: int = Query(default=1, ge=1, le=1000),
    page_size: int = Query(default=20, ge=1, le=100),
) -> ExploreResponse:
    snap = _engine(request).snapshot
    if snap is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The patent corpus is not loaded")
    try:
        filters = SearchFilters(
            classification_prefixes=[c for c in (classification or "").split(",") if c.strip()],
            published_from=published_from,
            published_to=published_to,
            deduplicate_families=False,
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc)) from exc
    if q and q.strip():
        ids = [d for d, _ in snap.lexical_search(q, 1000, filters)]
        docs = [snap.docs[i] for i in ids]
    else:
        docs = sorted(snap.eligible(filters), key=lambda d: (d.publication_date or "", d.id), reverse=True)
    if applicant:
        needle = applicant.lower()
        docs = [d for d in docs if any(needle in a.lower() for a in d.applicants)]
    start = (page - 1) * page_size
    return ExploreResponse(
        total=len(docs),
        page=page,
        page_size=page_size,
        items=[summary_from_record(d, with_abstract=True) for d in docs[start : start + page_size]],
    )


@router.post("/patents/compare", response_model=CompareResponse)
def compare(request: Request, body: CompareRequest, _: User = Depends(current_user)) -> CompareResponse:
    snap = _engine(request).snapshot
    if snap is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The patent corpus is not loaded")
    ids = list(dict.fromkeys(body.doc_ids))
    unknown = [d for d in ids if d not in snap.docs]
    if unknown:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, {"message": "Unknown document ids", "doc_ids": unknown}
        )
    docs = [snap.docs[i] for i in ids]
    terms: dict[str, set[str]] = {}
    for d in docs:
        text = " ".join([d.title, d.abstract or ""] + [p.text for p in d.passages if p.section == "CLAIM"])
        terms[d.id] = set(content_terms(text))
    shared_terms = set.intersection(*terms.values()) if terms else set()
    df = Counter(t for s in terms.values() for t in s)
    pairwise = {}
    for a, b in combinations(ids, 2):
        union = terms[a] | terms[b]
        pairwise[f"{a}|{b}"] = round(len(terms[a] & terms[b]) / len(union), 4) if union else 0.0
    shared_cls = set.intersection(*(set(d.classification_codes) for d in docs))
    shared_cit = set.intersection(*(set(d.citation_ids) for d in docs))
    return CompareResponse(
        documents=[summary_from_record(d, with_abstract=True) for d in docs],
        shared_classifications=sorted(shared_cls),
        shared_citations=sorted(shared_cit),
        shared_terms=sorted(shared_terms, key=lambda t: (-snap.idf(t), t))[:40] if df else [],
        pairwise_term_overlap=pairwise,
    )


@router.get("/patents/{doc_id}/graph", response_model=GraphOut)
def citation_graph(
    request: Request, doc_id: str, _: User = Depends(current_user), db: Session = Depends(get_db)
) -> GraphOut:
    doc = _load_doc(request, db, doc_id)
    snap = _engine(request).snapshot
    in_corpus = snap.docs if snap else {}
    nodes = {doc.id: GraphNode(id=doc.id, label=doc.publication_number, title=doc.title, in_corpus=True, role="focus")}
    edges: list[GraphEdge] = []
    for c in doc.citations or []:
        cid = c.get("id")
        if not cid or cid == doc.id:
            continue
        rec = in_corpus.get(cid)
        if cid not in nodes:
            nodes[cid] = GraphNode(
                id=cid,
                label=rec.publication_number if rec else cid,
                title=rec.title if rec else None,
                in_corpus=rec is not None,
                role="cites",
                category=c.get("category"),
            )
        edges.append(
            GraphEdge(source=doc.id, target=cid, category=c.get("category"), origin=c.get("source", "unknown"))
        )
    for d in in_corpus.values():
        if doc.id in d.citation_ids and d.id != doc.id:
            nodes.setdefault(
                d.id, GraphNode(id=d.id, label=d.publication_number, title=d.title, in_corpus=True, role="cited_by")
            )
            edges.append(GraphEdge(source=d.id, target=doc.id, category=None, origin="examiner"))
    return GraphOut(nodes=list(nodes.values()), edges=edges)


@router.get("/corpus/coverage", response_model=CoverageOut)
def coverage(request: Request, _: User = Depends(current_user), db: Session = Depends(get_db)) -> CoverageOut:
    counts = dict(
        db.execute(
            select(PatentDocument.verification_status, func.count()).group_by(PatentDocument.verification_status)
        ).all()
    )
    authentic = db.execute(
        select(
            PatentDocument.classification_codes,
            PatentDocument.publication_date,
            PatentDocument.kind,
            PatentDocument.source_name,
        ).where(PatentDocument.verification_status == "AUTHENTIC")
    ).all()
    sub: Counter[str] = Counter()
    grp: Counter[str] = Counter()
    years: Counter[str] = Counter()
    kinds: Counter[str] = Counter()
    sources: set[str] = set()
    for codes, pub, kind, src in authentic:
        main = (codes or [""])[0].replace(" ", "")
        if main:
            sub[main[:4]] += 1
            grp[main.split("/")[0]] += 1
        if pub:
            years[pub[:4]] += 1
        kinds[kind or "?"] += 1
        if src:
            sources.add(src)
    passages = db.execute(
        select(func.count())
        .select_from(PatentPassage)
        .join(PatentDocument)
        .where(PatentDocument.verification_status == "AUTHENTIC")
    ).scalar_one()
    quarantine = [
        {"doc_id": i, "publication_number": p, "issues": iss}
        for i, p, iss in db.execute(
            select(PatentDocument.id, PatentDocument.publication_number, PatentDocument.validation_issues)
            .where(PatentDocument.verification_status == "QUARANTINED")
            .limit(100)
        ).all()
    ]
    manifest: dict[str, Any] | None = None
    mpath = Path(request.app.state.settings.CORPUS_PATH).with_suffix("").with_suffix(".manifest.json")
    if mpath.exists():
        raw = json.loads(mpath.read_text())
        manifest = {k: raw[k] for k in raw if k not in ("documents", "skipped")}
    snap = _engine(request).snapshot
    return CoverageOut(
        authentic_documents=counts.get("AUTHENTIC", 0),
        synthetic_documents=counts.get("SYNTHETIC", 0),
        quarantined_documents=counts.get("QUARANTINED", 0),
        passages=passages,
        by_ipc_subclass=dict(sub.most_common()),
        by_ipc_group=dict(grp.most_common(30)),
        by_year=dict(sorted(years.items())),
        by_kind=dict(kinds.most_common()),
        sources=sorted(sources),
        fingerprint=snap.fingerprint if snap else None,
        manifest=manifest,
        quarantine=quarantine,
    )


# ---------------------------------------------------------------------------------------------
# Saved documents
# ---------------------------------------------------------------------------------------------


def _saved_out(s: SavedDocument, d: PatentDocument) -> SavedDocumentOut:
    return SavedDocumentOut(
        id=s.id,
        doc_id=s.doc_id,
        project_id=s.project_id,
        tags=list(s.tags or []),
        notes=s.notes,
        created_at=s.created_at,
        document=summary_from_row(d),
    )


@router.get("/saved-documents", response_model=list[SavedDocumentOut])
def list_saved(
    ctx: WorkspaceContext = Depends(workspace_context), project_id: str | None = Query(default=None)
) -> list[SavedDocumentOut]:
    _, readable = accessible_matter_ids(ctx)
    q = (
        select(SavedDocument, PatentDocument)
        .join(PatentDocument, PatentDocument.id == SavedDocument.doc_id)
        .where(SavedDocument.workspace_id == ctx.workspace_id)
    )
    if project_id:
        get_matter(ctx, project_id)
        q = q.where(SavedDocument.project_id == project_id)
    rows = ctx.db.execute(q.order_by(SavedDocument.created_at.desc())).all()
    return [_saved_out(s, d) for s, d in rows if s.project_id is None or s.project_id in readable]


@router.post("/saved-documents", response_model=SavedDocumentOut, status_code=201)
def save_document(
    request: Request, body: SavedDocumentCreate, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> SavedDocumentOut:
    doc = _load_doc(request, ctx.db, body.doc_id)
    if body.project_id:
        get_matter(ctx, body.project_id)
    existing = ctx.db.execute(
        select(SavedDocument).where(
            SavedDocument.workspace_id == ctx.workspace_id,
            SavedDocument.doc_id == body.doc_id,
            SavedDocument.project_id.is_(None)
            if body.project_id is None
            else SavedDocument.project_id == body.project_id,
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "Already saved in this scope")
    s = SavedDocument(
        workspace_id=ctx.workspace_id,
        user_id=ctx.user.id,
        project_id=body.project_id,
        doc_id=doc.id,
        tags=[t.strip()[:40] for t in body.tags if t.strip()],
        notes=body.notes,
    )
    ctx.db.add(s)
    audit(
        ctx.db,
        action="document.saved",
        resource_type="document",
        resource_id=doc.id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
        details={"project_id": body.project_id},
    )
    ctx.db.commit()
    return _saved_out(s, doc)


@router.delete("/saved-documents/{saved_id}", status_code=204)
def unsave_document(
    request: Request, saved_id: str, ctx: WorkspaceContext = Depends(require_role("RESEARCHER"))
) -> None:
    s = ctx.db.get(SavedDocument, saved_id)
    if s is None or s.workspace_id != ctx.workspace_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Saved document not found")
    if s.project_id:
        get_matter(ctx, s.project_id)
    ctx.db.delete(s)
    audit(
        ctx.db,
        action="document.unsaved",
        resource_type="document",
        resource_id=s.doc_id,
        user=ctx.user,
        workspace_id=ctx.workspace_id,
        request=request,
    )
    ctx.db.commit()
