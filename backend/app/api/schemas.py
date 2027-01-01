"""
Typed API contracts (request and response bodies).

Retrieval domain models (filters, claim elements, evidence, results) live in
``backend.app.retrieval.models`` and are reused here unchanged.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from backend.app.retrieval.models import (
    DecomposedClaim,
    EvidenceItem,
    ExecutionMode,
    ResultDocument,
    ReviewDecision,
    SearchFilters,
    StageReport,
)

WorkspaceRole = Literal["OWNER", "ADMIN", "RESEARCHER", "REVIEWER", "VIEWER"]
Relevance = Literal["UNREVIEWED", "RELEVANT", "PARTIALLY_RELEVANT", "NOT_RELEVANT"]


class Message(BaseModel):
    detail: str


# ---------------------------------------------------------------------------------------------
# Auth
# ---------------------------------------------------------------------------------------------


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)
    full_name: str = Field(min_length=1, max_length=200)
    organization_name: str | None = Field(default=None, max_length=200)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class SetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=200)
    new_password: str = Field(min_length=1, max_length=200)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=200)
    new_password: str = Field(min_length=1, max_length=200)


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    org_id: str | None
    organization_name: str | None
    org_role: str
    is_platform_admin: bool
    default_workspace_id: str | None
    onboarding_completed: bool
    preferences: dict[str, Any]


class SessionOut(BaseModel):
    user: UserOut
    csrf_token: str
    expires_at: dt.datetime
    access_token: str | None = Field(
        default=None, description="Only returned when the client asks for a bearer token (API clients)."
    )


class OnboardingRequest(BaseModel):
    completed: bool = True
    preferences: dict[str, Any] = Field(default_factory=dict)

    @field_validator("preferences")
    @classmethod
    def _small(cls, v: dict[str, Any]) -> dict[str, Any]:
        if len(str(v)) > 4000:
            raise ValueError("preferences too large")
        return v


# ---------------------------------------------------------------------------------------------
# Workspaces / organisation
# ---------------------------------------------------------------------------------------------


class WorkspaceOut(BaseModel):
    id: str
    name: str
    description: str | None
    workspace_type: str
    org_id: str | None
    role: WorkspaceRole


class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)


class MemberOut(BaseModel):
    user_id: str
    email: str
    full_name: str
    status: str
    org_role: str
    workspace_role: WorkspaceRole | None


class InviteRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=200)
    role: Literal["ADMIN", "RESEARCHER", "REVIEWER", "VIEWER"] = "RESEARCHER"


class InviteOut(BaseModel):
    member: MemberOut
    invitation_sent: bool
    detail: str


class MemberUpdate(BaseModel):
    role: Literal["ADMIN", "RESEARCHER", "REVIEWER", "VIEWER"] | None = None
    status: Literal["ACTIVE", "SUSPENDED"] | None = None


class OrganizationOut(BaseModel):
    id: str
    name: str
    slug: str
    member_count: int
    workspace_count: int


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    created_at: dt.datetime
    user_email: str | None
    action: str
    resource_type: str
    resource_id: str | None
    workspace_id: str | None
    details: dict[str, Any]


class UsageOut(BaseModel):
    workspace_id: str
    searches_total: int
    searches_last_30_days: int
    iterative_searches: int
    confidential_searches: int
    evidence_cells: int
    evidence_reviewed: int
    saved_documents: int
    matters: int


# ---------------------------------------------------------------------------------------------
# Matters
# ---------------------------------------------------------------------------------------------


class MatterCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    matter_number: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=4000)
    client_name: str | None = Field(default=None, max_length=200)
    technical_domain: str | None = Field(default=None, max_length=100)
    is_confidential: bool = False


class MatterUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    matter_number: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=4000)
    client_name: str | None = Field(default=None, max_length=200)
    technical_domain: str | None = Field(default=None, max_length=100)
    status: Literal["ACTIVE", "ON_HOLD", "CLOSED"] | None = None
    is_confidential: bool | None = None


class MatterOut(BaseModel):
    id: str
    name: str
    matter_number: str | None
    description: str | None
    client_name: str | None
    technical_domain: str | None
    status: str
    is_confidential: bool
    created_at: dt.datetime
    updated_at: dt.datetime
    created_by_user_id: str | None
    member_count: int
    search_count: int
    saved_count: int
    can_access_content: bool
    my_matter_role: str | None


class MatterMemberAdd(BaseModel):
    user_id: str
    role: Literal["LEAD", "MEMBER"] = "MEMBER"


class MatterMemberOut(BaseModel):
    user_id: str
    email: str
    full_name: str
    role: str
    added_at: dt.datetime


# ---------------------------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------------------------


class SearchRequest(BaseModel):
    claim: str = Field(min_length=10, description="Claim text. Sent in the request body only, never in URLs.")
    project_id: str | None = None
    filters: SearchFilters = Field(default_factory=SearchFilters)
    top_k: int = Field(default=10, ge=1, le=50)
    ephemeral: bool = Field(default=False, description="Do not persist the claim, results or evidence.")


class PrivacyOut(BaseModel):
    external_ai_allowed: bool
    persisted: bool
    reasons: list[str]
    external_calls_attempted: int


class CorpusInfo(BaseModel):
    documents: int
    fingerprint: str | None
    searchable_statuses: list[str]


class SearchResponse(BaseModel):
    search_id: str | None
    persisted: bool
    search_type: Literal["STANDARD", "ITERATIVE", "CLAIM_MAP"]
    status: Literal["COMPLETED", "PARTIAL"]
    execution_mode: ExecutionMode
    degraded_stages: list[str]
    privacy: PrivacyOut
    decomposition: DecomposedClaim
    stages: dict[str, StageReport]
    results: list[ResultDocument]
    total_ms: float
    corpus: CorpusInfo
    project_id: str | None
    created_at: dt.datetime
    iterative: dict[str, Any] | None = None
    notice: str = (
        "Rankings and match levels are automated signals for professional review. "
        "Scores are uncalibrated and are not probabilities or legal conclusions."
    )


class SearchSummary(BaseModel):
    id: str
    created_at: dt.datetime
    search_type: str
    status: str
    execution_mode: str
    project_id: str | None
    confidential: bool
    claim_preview: str
    result_count: int
    element_count: int
    evidence_cells: int
    reviewed_cells: int
    user_email: str | None


class MultiClaimMapRequest(BaseModel):
    claims: list[str] = Field(min_length=1, max_length=10)
    doc_ids: list[str] = Field(min_length=1, max_length=10)
    project_id: str | None = None
    ephemeral: bool = False


class ClaimMapOut(BaseModel):
    claim_index: int
    search_id: str | None
    decomposition: DecomposedClaim
    stages: dict[str, StageReport]
    documents: list[ResultDocument]


class MultiClaimMapResponse(BaseModel):
    persisted: bool
    privacy: PrivacyOut
    claims: list[ClaimMapOut]
    notice: str = SearchResponse.model_fields["notice"].default


# ---------------------------------------------------------------------------------------------
# Evidence / review
# ---------------------------------------------------------------------------------------------


class EvidenceReviewOut(BaseModel):
    decision: str
    previous_decision: str
    notes: str | None
    reviewer_email: str
    created_at: dt.datetime


class EvidenceRecordOut(EvidenceItem):
    id: str
    search_id: str
    doc_id: str
    publication_number: str | None = None
    review_decision: ReviewDecision
    review_notes: str | None
    reviewed_by_email: str | None
    reviewed_at: dt.datetime | None
    history: list[EvidenceReviewOut] = Field(default_factory=list)


class ReviewRequest(BaseModel):
    decision: ReviewDecision
    notes: str | None = Field(default=None, max_length=4000)


class AnnotateRequest(BaseModel):
    doc_id: str
    relevance: Relevance
    notes: str | None = Field(default=None, max_length=4000)


class AnnotationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    doc_id: str
    relevance: str
    notes: str | None
    user_email: str | None
    updated_at: dt.datetime


class SearchDetail(BaseModel):
    summary: SearchSummary
    response: SearchResponse
    annotations: list[AnnotationOut]
    evidence: list[EvidenceRecordOut]


# ---------------------------------------------------------------------------------------------
# Patents / corpus
# ---------------------------------------------------------------------------------------------


class PassageOut(BaseModel):
    id: str
    section: str
    number: str | None
    label: str
    heading: str | None
    text: str


class CitationOut(BaseModel):
    id: str | None
    raw: str
    category: str | None
    source: str
    passages: str | None = None
    in_corpus: bool
    title: str | None = None


class DocumentSummary(BaseModel):
    doc_id: str
    publication_number: str
    title: str
    applicants: list[str]
    publication_date: str | None
    priority_date: str | None
    country: str
    kind: str | None
    classification_codes: list[str]
    verification_status: str
    source_url: str | None
    abstract: str | None = None


class DocumentDetail(DocumentSummary):
    inventors: list[str]
    filing_date: str | None
    first_publication_date: str | None
    application_number: str | None
    family_id: str | None
    language: str | None
    classification_scheme: str
    source_name: str | None
    retrieved_at: str | None
    content_sha256: str
    source_sha256: str | None
    parser_version: str | None
    version: int
    passages: list[PassageOut]
    citations: list[CitationOut]
    cited_by: list[DocumentSummary]


class ExploreResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[DocumentSummary]


class CompareRequest(BaseModel):
    doc_ids: list[str] = Field(min_length=2, max_length=4)


class CompareResponse(BaseModel):
    documents: list[DocumentSummary]
    shared_classifications: list[str]
    shared_citations: list[str]
    shared_terms: list[str]
    pairwise_term_overlap: dict[str, float]
    note: str = "Term overlap is a lexical Jaccard measure over content terms; it is not a legal comparison."


class GraphNode(BaseModel):
    id: str
    label: str
    title: str | None
    in_corpus: bool
    role: Literal["focus", "cites", "cited_by"]
    category: str | None = None


class GraphEdge(BaseModel):
    source: str
    target: str
    category: str | None
    origin: str


class GraphOut(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class SavedDocumentCreate(BaseModel):
    doc_id: str
    project_id: str | None = None
    tags: list[str] = Field(default_factory=list, max_length=20)
    notes: str | None = Field(default=None, max_length=4000)


class SavedDocumentOut(BaseModel):
    id: str
    doc_id: str
    project_id: str | None
    tags: list[str]
    notes: str | None
    created_at: dt.datetime
    document: DocumentSummary


class CoverageOut(BaseModel):
    authentic_documents: int
    synthetic_documents: int
    quarantined_documents: int
    passages: int
    by_ipc_subclass: dict[str, int]
    by_ipc_group: dict[str, int]
    by_year: dict[str, int]
    by_kind: dict[str, int]
    sources: list[str]
    fingerprint: str | None
    manifest: dict[str, Any] | None
    quarantine: list[dict[str, Any]]
