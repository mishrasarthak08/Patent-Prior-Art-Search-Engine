"""
Domain models shared by the retrieval pipeline, iterative search, evidence analysis and the API.

There is exactly one evidence model (``EvidenceItem``) and one filter model (``SearchFilters``);
standard search, iterative search, the multi-document chart and the evidence ledger all use them.
"""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

StageState = Literal["COMPLETED", "SKIPPED", "UNAVAILABLE", "FAILED", "TIMED_OUT"]
ExecutionMode = Literal["LEXICAL_ONLY", "HYBRID", "LEXICAL_RERANKED", "HYBRID_RERANKED"]
SupportLevel = Literal["STRONG_MATCH", "PARTIAL_MATCH", "WEAK_MATCH", "CONFLICT", "NO_MATCH", "UNAVAILABLE"]
SUPPORT_ORDER: dict[str, int] = {
    "UNAVAILABLE": -1,
    "NO_MATCH": 0,
    "CONFLICT": 1,
    "WEAK_MATCH": 2,
    "PARTIAL_MATCH": 3,
    "STRONG_MATCH": 4,
}
ReviewDecision = Literal["UNREVIEWED", "ACCEPTED", "PARTIAL", "REJECTED", "NEEDS_FOLLOW_UP"]

_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_CODE = re.compile(r"^[A-HZ]\d{0,2}[A-Z]?\d{0,4}(/\d{0,6})?$")


def normalize_classification(code: str) -> str:
    return re.sub(r"\s+", "", code or "").upper()


class SearchFilters(BaseModel):
    """
    Filters applied identically by lexical and dense retrieval, fusion, and citation/family expansion.

    ``prior_art_cutoff`` keeps only documents published strictly before the date (typically the
    priority date of the claim under examination).
    """

    classification_prefixes: list[str] = Field(default_factory=list, max_length=20)
    jurisdictions: list[str] = Field(default_factory=list, max_length=10)
    published_from: str | None = None
    published_to: str | None = None
    prior_art_cutoff: str | None = None
    deduplicate_families: bool = True
    exclude_doc_ids: list[str] = Field(default_factory=list, max_length=200)

    @field_validator("classification_prefixes")
    @classmethod
    def _codes(cls, v: list[str]) -> list[str]:
        out = []
        for code in v:
            c = normalize_classification(code)
            if not c:
                continue
            if not _CODE.match(c):
                raise ValueError(f"invalid classification prefix: {code!r}")
            out.append(c)
        return out

    @field_validator("jurisdictions")
    @classmethod
    def _juris(cls, v: list[str]) -> list[str]:
        out = []
        for j in v:
            j2 = j.strip().upper()
            if not re.fullmatch(r"[A-Z]{2}", j2):
                raise ValueError(f"invalid jurisdiction code: {j!r}")
            out.append(j2)
        return out

    @field_validator("published_from", "published_to", "prior_art_cutoff")
    @classmethod
    def _date(cls, v: str | None) -> str | None:
        if v in (None, ""):
            return None
        if not _DATE.match(v):
            raise ValueError("dates must be YYYY-MM-DD")
        return v

    @model_validator(mode="after")
    def _range(self) -> SearchFilters:
        if self.published_from and self.published_to and self.published_from > self.published_to:
            raise ValueError("published_from must not be after published_to")
        return self


class ClaimElement(BaseModel):
    element_id: str
    text: str
    element_type: Literal["preamble", "structural", "functional", "compositional", "numeric", "method_step"] = (
        "structural"
    )
    start_char: int | None = Field(default=None, description="Offset of `text` in the submitted claim")
    end_char: int | None = None
    offsets_verified: bool = Field(
        default=False, description="True when raw_claim[start_char:end_char] == text was checked"
    )
    key_terms: list[str] = Field(default_factory=list)
    hyde_passage: str | None = None


class DecomposedClaim(BaseModel):
    raw_claim: str
    preamble: str | None = None
    preamble_start: int | None = None
    preamble_end: int | None = None
    transition: str | None = None
    elements: list[ClaimElement]
    method: Literal["rule_based", "llm"] = "rule_based"


class NumericCheck(BaseModel):
    quantity_text: str  # the constraint as written in the limitation, e.g. "2.0 wt% to 8.0 wt%"
    unit: str
    claim_range: tuple[float | None, float | None]
    passage_values: list[str] = Field(default_factory=list)
    outcome: Literal["SATISFIED", "OVERLAPS", "CONFLICT", "NOT_STATED"]


class EvidenceItem(BaseModel):
    """
    One limitation x one candidate document.

    Literal verification (``quote_verified``: the quote is the exact text at
    ``passage_id[char_start:char_end]`` of the canonical document) is independent of the
    automated technical classification (``support_level``), which is a heuristic signal for a
    reviewer and never a legal conclusion.
    """

    element_id: str
    limitation_text: str
    support_level: SupportLevel
    analysis_method: Literal["lexical_coverage", "lexical_dense_localization", "unavailable"]
    quote: str | None = None
    quote_verified: bool = False
    passage_id: str | None = None
    section: Literal["ABSTRACT", "CLAIM", "DESCRIPTION"] | None = None
    passage_number: str | None = None
    passage_label: str | None = None
    char_start: int | None = None
    char_end: int | None = None
    document_sha256: str | None = None
    score: float = Field(default=0.0, description="Term-coverage score in [0, 1]; not a probability")
    matched_terms: list[str] = Field(default_factory=list)
    missing_terms: list[str] = Field(default_factory=list)
    numeric_checks: list[NumericCheck] = Field(default_factory=list)
    rationale: str


class ResultDocument(BaseModel):
    doc_id: str
    publication_number: str
    title: str
    applicants: list[str] = Field(default_factory=list)
    publication_date: str | None = None
    priority_date: str | None = None
    country: str | None = None
    classification_codes: list[str] = Field(default_factory=list)
    family_id: str | None = None
    family_members_collapsed: list[str] = Field(default_factory=list)
    verification_status: str
    source_url: str | None = None
    snippet: str | None = None
    rank: int
    retrieval_sources: list[str] = Field(default_factory=list)
    scores: dict[str, float] = Field(
        default_factory=dict, description="Raw per-stage ranking scores. Uncalibrated; not probabilities."
    )
    element_hits: list[str] = Field(
        default_factory=list, description="Element ids whose sub-queries retrieved this doc"
    )
    evidence: list[EvidenceItem] = Field(default_factory=list)
    evidence_status: Literal["ANALYZED", "NOT_ANALYZED"] = "NOT_ANALYZED"


class StageReport(BaseModel):
    status: StageState
    detail: str | None = None
    duration_ms: float = 0.0
    provider: str | None = None
    count: int | None = None
