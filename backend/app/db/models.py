"""
Relational schema.

Tenancy: organisations own ORGANIZATION workspaces; every user also has a private PERSONAL
workspace. All research artefacts (matters, searches, evidence, annotations, saved documents)
carry ``workspace_id`` and are protected by row-level security on PostgreSQL.

Public reference data (patent documents and passages) is shared across tenants.
"""

from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.session import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.UTC).replace(tzinfo=None)


class Organization(Base):
    __tablename__ = "organizations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(255))
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)

    users: Mapped[list[User]] = relationship(back_populates="organization")
    workspaces: Mapped[list[Workspace]] = relationship(back_populates="organization")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    org_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id"), index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(255))
    hashed_password: Mapped[str | None] = mapped_column(String(255))
    # Organisation-level role: OWNER | ADMIN | MEMBER. Workspace permissions live on memberships.
    org_role: Mapped[str] = mapped_column(String(20), default="MEMBER")
    is_platform_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE")  # ACTIVE | INVITED | SUSPENDED | DELETED
    session_version: Mapped[int] = mapped_column(Integer, default=1)
    password_reset_token_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    password_reset_expires_at: Mapped[dt.datetime | None] = mapped_column(DateTime)
    default_workspace_id: Mapped[str | None] = mapped_column(String(36))
    onboarding_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)

    organization: Mapped[Organization | None] = relationship(back_populates="users")
    memberships: Mapped[list[WorkspaceMembership]] = relationship(back_populates="user", cascade="all, delete-orphan")

    @property
    def is_enabled(self) -> bool:
        return self.status == "ACTIVE"


class Workspace(Base):
    __tablename__ = "workspaces"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    org_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text)
    workspace_type: Mapped[str] = mapped_column(String(20), default="ORGANIZATION")  # PERSONAL | ORGANIZATION
    owner_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)

    organization: Mapped[Organization | None] = relationship(back_populates="workspaces")
    memberships: Mapped[list[WorkspaceMembership]] = relationship(
        back_populates="workspace", cascade="all, delete-orphan"
    )


class WorkspaceMembership(Base):
    __tablename__ = "workspace_memberships"
    __table_args__ = (UniqueConstraint("workspace_id", "user_id", name="uq_workspace_user"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    # OWNER | ADMIN | RESEARCHER | REVIEWER | VIEWER
    role: Mapped[str] = mapped_column(String(20), default="RESEARCHER")
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)

    workspace: Mapped[Workspace] = relationship(back_populates="memberships")
    user: Mapped[User] = relationship(back_populates="memberships")


class Project(Base):
    """A matter: the unit of client work inside a workspace. Confidential matters are ethical-walled."""

    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(255))
    matter_number: Mapped[str | None] = mapped_column(String(100), index=True)
    description: Mapped[str | None] = mapped_column(Text)
    client_name: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(20), default="ACTIVE")  # ACTIVE | ON_HOLD | CLOSED
    technical_domain: Mapped[str | None] = mapped_column(String(100))
    is_confidential: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    members: Mapped[list[ProjectMember]] = relationship(back_populates="project", cascade="all, delete-orphan")


class ProjectMember(Base):
    __tablename__ = "project_members"
    __table_args__ = (UniqueConstraint("project_id", "user_id", name="uq_project_user"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(20), default="MEMBER")  # LEAD | MEMBER
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)

    project: Mapped[Project] = relationship(back_populates="members")
    user: Mapped[User] = relationship()


class PatentDocument(Base):
    """Public reference publication (shared by all tenants)."""

    __tablename__ = "patent_documents"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # e.g. EP3787077 (one row per EP number)
    publication_number: Mapped[str] = mapped_column(String(64), index=True)  # e.g. EP3787077A1
    country: Mapped[str] = mapped_column(String(4), index=True)
    kind: Mapped[str | None] = mapped_column(String(4))
    language: Mapped[str | None] = mapped_column(String(4))
    title: Mapped[str] = mapped_column(String(1000))
    abstract: Mapped[str | None] = mapped_column(Text)
    classification_codes: Mapped[list] = mapped_column(JSON, default=list)
    classification_scheme: Mapped[str] = mapped_column(String(10), default="IPC")
    publication_date: Mapped[str | None] = mapped_column(String(10), index=True)
    first_publication_date: Mapped[str | None] = mapped_column(String(10), index=True)
    filing_date: Mapped[str | None] = mapped_column(String(10))
    priority_date: Mapped[str | None] = mapped_column(String(10), index=True)
    application_number: Mapped[str | None] = mapped_column(String(32))
    family_id: Mapped[str | None] = mapped_column(String(255), index=True)
    applicants: Mapped[list] = mapped_column(JSON, default=list)
    inventors: Mapped[list] = mapped_column(JSON, default=list)
    citations: Mapped[list] = mapped_column(JSON, default=list)  # [{id, raw, category, source, passages}]
    # AUTHENTIC: parsed verbatim from an official source.  SYNTHETIC: fabricated fixture (tests/demos only).
    # QUARANTINED: failed validation; never served.
    verification_status: Mapped[str] = mapped_column(String(16), default="QUARANTINED", index=True)
    source_name: Mapped[str | None] = mapped_column(String(255))
    source_url: Mapped[str | None] = mapped_column(String(500))
    retrieved_at: Mapped[str | None] = mapped_column(String(40))
    content_sha256: Mapped[str] = mapped_column(String(64))  # hash of canonical normalised text (see corpus.store)
    source_sha256: Mapped[str | None] = mapped_column(String(64))  # hash of the raw source payload
    parser_version: Mapped[str | None] = mapped_column(String(32))
    version: Mapped[int] = mapped_column(Integer, default=1)
    validation_issues: Mapped[list] = mapped_column(JSON, default=list)
    ingested_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    passages: Mapped[list[PatentPassage]] = relationship(
        back_populates="document", cascade="all, delete-orphan", order_by="PatentPassage.seq"
    )

    @property
    def primary_applicant(self) -> str | None:
        return self.applicants[0] if self.applicants else None


class PatentPassage(Base):
    """Canonical citable text unit: abstract, one claim, or one numbered description paragraph."""

    __tablename__ = "patent_passages"
    __table_args__ = (Index("ix_passages_doc_seq", "doc_id", "seq", unique=True),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True)  # f"{doc_id}:{seq}"
    doc_id: Mapped[str] = mapped_column(ForeignKey("patent_documents.id", ondelete="CASCADE"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    section: Mapped[str] = mapped_column(String(16))  # ABSTRACT | CLAIM | DESCRIPTION
    number: Mapped[str | None] = mapped_column(String(16))  # paragraph "0023" or claim "4" as printed
    heading: Mapped[str | None] = mapped_column(String(500))
    text: Mapped[str] = mapped_column(Text)

    document: Mapped[PatentDocument] = relationship(back_populates="passages")

    @property
    def label(self) -> str:
        if self.section == "ABSTRACT":
            return "Abstract"
        if self.section == "CLAIM":
            return f"Claim {self.number}" if self.number else "Claim"
        return f"[{self.number}]" if self.number else "Description (unnumbered)"


class SearchExecution(Base):
    __tablename__ = "search_executions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)
    project_id: Mapped[str | None] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    search_type: Mapped[str] = mapped_column(String(16), default="STANDARD")  # STANDARD | ITERATIVE
    status: Mapped[str] = mapped_column(String(16), default="COMPLETED")  # COMPLETED | PARTIAL | FAILED
    execution_mode: Mapped[str] = mapped_column(String(32))  # LEXICAL_ONLY | HYBRID | HYBRID_RERANKED | ...
    confidential: Mapped[bool] = mapped_column(Boolean, default=False)
    raw_claim: Mapped[str] = mapped_column(Text)
    claim_sha256: Mapped[str] = mapped_column(String(64))
    decomposition: Mapped[dict] = mapped_column(JSON, default=dict)
    parameters: Mapped[dict] = mapped_column(JSON, default=dict)
    stage_status: Mapped[dict] = mapped_column(JSON, default=dict)
    timings_ms: Mapped[dict] = mapped_column(JSON, default=dict)
    candidate_count: Mapped[int] = mapped_column(Integer, default=0)
    result_count: Mapped[int] = mapped_column(Integer, default=0)
    results: Mapped[list] = mapped_column(JSON, default=list)
    iterative_details: Mapped[dict | None] = mapped_column(JSON)
    corpus_fingerprint: Mapped[str | None] = mapped_column(String(64))
    engine_version: Mapped[str | None] = mapped_column(String(32))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, index=True)


class EvidenceMapping(Base):
    """One claim limitation mapped against one candidate document within one search."""

    __tablename__ = "evidence_mappings"
    __table_args__ = (UniqueConstraint("search_id", "doc_id", "element_id", name="uq_evidence_cell"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    search_id: Mapped[str] = mapped_column(ForeignKey("search_executions.id", ondelete="CASCADE"), index=True)
    doc_id: Mapped[str] = mapped_column(ForeignKey("patent_documents.id"), index=True)
    element_id: Mapped[str] = mapped_column(String(32))
    limitation_text: Mapped[str] = mapped_column(Text)
    support_level: Mapped[str] = mapped_column(String(32))
    analysis_method: Mapped[str] = mapped_column(String(32))
    quote: Mapped[str | None] = mapped_column(Text)
    quote_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    passage_id: Mapped[str | None] = mapped_column(String(80))
    section: Mapped[str | None] = mapped_column(String(16))
    passage_number: Mapped[str | None] = mapped_column(String(16))
    char_start: Mapped[int | None] = mapped_column(Integer)
    char_end: Mapped[int | None] = mapped_column(Integer)
    document_sha256: Mapped[str | None] = mapped_column(String(64))
    score: Mapped[float] = mapped_column(Float, default=0.0)
    matched_terms: Mapped[list] = mapped_column(JSON, default=list)
    missing_terms: Mapped[list] = mapped_column(JSON, default=list)
    numeric_checks: Mapped[list] = mapped_column(JSON, default=list)
    rationale: Mapped[str | None] = mapped_column(Text)
    provenance: Mapped[dict] = mapped_column(JSON, default=dict)
    review_decision: Mapped[str] = mapped_column(String(20), default="UNREVIEWED")
    review_notes: Mapped[str | None] = mapped_column(Text)
    reviewed_by_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    reviewed_by_email: Mapped[str | None] = mapped_column(String(255))
    reviewed_at: Mapped[dt.datetime | None] = mapped_column(DateTime)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)

    reviews: Mapped[list[EvidenceReview]] = relationship(
        back_populates="evidence", cascade="all, delete-orphan", order_by="EvidenceReview.created_at"
    )


class EvidenceReview(Base):
    """Append-only history of human review decisions on an evidence cell."""

    __tablename__ = "evidence_reviews"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    evidence_id: Mapped[str] = mapped_column(ForeignKey("evidence_mappings.id", ondelete="CASCADE"), index=True)
    decision: Mapped[str] = mapped_column(String(20))
    previous_decision: Mapped[str] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text)
    reviewer_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    reviewer_email: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)

    evidence: Mapped[EvidenceMapping] = relationship(back_populates="reviews")


class Annotation(Base):
    """Candidate-level relevance note on a search result."""

    __tablename__ = "annotations"
    __table_args__ = (UniqueConstraint("search_id", "doc_id", name="uq_annotation_search_doc"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    search_id: Mapped[str] = mapped_column(ForeignKey("search_executions.id", ondelete="CASCADE"), index=True)
    doc_id: Mapped[str] = mapped_column(ForeignKey("patent_documents.id"), index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    user_email: Mapped[str | None] = mapped_column(String(255))
    relevance: Mapped[str] = mapped_column(String(20), default="UNREVIEWED")
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class SavedDocument(Base):
    __tablename__ = "saved_documents"
    __table_args__ = (UniqueConstraint("workspace_id", "project_id", "doc_id", name="uq_saved_scope"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    workspace_id: Mapped[str] = mapped_column(ForeignKey("workspaces.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    project_id: Mapped[str | None] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    doc_id: Mapped[str] = mapped_column(ForeignKey("patent_documents.id"), index=True)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


class AuditLog(Base):
    """Security and activity log. Never stores claim text; only identifiers and hashes."""

    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    org_id: Mapped[str | None] = mapped_column(ForeignKey("organizations.id"), index=True)
    workspace_id: Mapped[str | None] = mapped_column(String(36), index=True)
    user_id: Mapped[str | None] = mapped_column(String(36), index=True)
    user_email: Mapped[str | None] = mapped_column(String(255))
    action: Mapped[str] = mapped_column(String(64), index=True)
    resource_type: Mapped[str] = mapped_column(String(64))
    resource_id: Mapped[str | None] = mapped_column(String(100))
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    ip_address: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, index=True)
