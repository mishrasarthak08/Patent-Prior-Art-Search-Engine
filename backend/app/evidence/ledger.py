"""
Evidence Integrity Ledger Engine
Tracks verifiable claim-to-evidence mappings with exact character offsets,
section/paragraph coordinates, cryptographic document hashes,
semantic support degree classification, and non-repudiable human audit decisions.
"""

import datetime
import hashlib
import logging
import re
from typing import Any

from sqlalchemy.orm import Session

from backend.app.db.models import AuditLog, EvidenceMapping, PatentDocument, Workspace
from backend.app.db.session import SessionLocal
from backend.app.schemas import LimitationEvidence

logger = logging.getLogger(__name__)


def _find_quote_span(quote: str, container: str) -> int:
    """Locates the character start offset of a quote inside a source container, handling short quotes and wrapped whitespace."""
    if not quote or not container:
        return 0
    anchor = quote[: min(len(quote), 30)].strip().lower()
    if anchor:
        idx = container.lower().find(anchor)
        if idx != -1:
            return idx
    tokens = quote.split()[:8]
    if tokens:
        pattern = r"\s+".join(re.escape(t) for t in tokens)
        match = re.search(pattern, container, re.IGNORECASE)
        if match:
            return match.start()
    return 0


def compute_document_hash(doc: PatentDocument) -> str:
    """Computes a SHA-256 fingerprint of the patent document text for immutable versioning."""
    content = (
        (doc.title or "")
        + "\n"
        + (doc.abstract or "")
        + "\n"
        + (doc.claims_text or "")
        + "\n"
        + (doc.description_text or "")
    )
    return hashlib.sha256(content.encode("utf-8")).hexdigest()[:16]


def locate_text_coordinates(quote: str, doc: PatentDocument) -> dict[str, Any]:
    """
    Finds exact section, paragraph number, and character offsets for an extracted quote.
    """
    if not quote:
        return {
            "section": "UNKNOWN",
            "paragraph_number": "N/A",
            "char_start": 0,
            "char_end": 0,
            "literal_match": False,
        }

    clean_quote = " ".join(quote.split())
    doc_text = str(doc.description_text or "")
    abstract_text = str(doc.abstract or "")

    # Check abstract
    if clean_quote.lower() in " ".join(abstract_text.split()).lower():
        start_idx = _find_quote_span(quote, abstract_text)
        return {
            "section": "ABSTRACT",
            "paragraph_number": "Abstract",
            "char_start": max(0, start_idx),
            "char_end": max(0, start_idx) + len(clean_quote),
            "literal_match": True,
        }

    # Check claims
    for idx, c in enumerate(doc.claims_list or []):
        c_str = str(c or "")
        if clean_quote.lower() in " ".join(c_str.split()).lower():
            start_idx = _find_quote_span(quote, c_str)
            return {
                "section": "CLAIMS",
                "paragraph_number": f"Claim {idx + 1}",
                "char_start": max(0, start_idx),
                "char_end": max(0, start_idx) + len(clean_quote),
                "literal_match": True,
            }

    # Check description with paragraph markers [0001], [0015], etc.
    paragraphs = re.split(r"(?=\[\d{4}\])", doc_text)
    cum_len = 0
    for p in paragraphs:
        p_clean = " ".join(p.split())
        if clean_quote.lower() in p_clean.lower():
            # Extract paragraph marker
            marker_match = re.match(r"\[(\d{4})\]", p.strip())
            p_marker = f"[{marker_match.group(1)}]" if marker_match else "[0001]"
            idx_in_p = _find_quote_span(quote, p)
            return {
                "section": "DETAILED_DESCRIPTION",
                "paragraph_number": p_marker,
                "char_start": cum_len + max(0, idx_in_p),
                "char_end": cum_len + max(0, idx_in_p) + len(clean_quote),
                "literal_match": True,
            }
        cum_len += len(p)

    return {
        "section": "DESCRIPTION",
        "paragraph_number": "[0001]",
        "char_start": 0,
        "char_end": len(quote),
        "literal_match": False,
    }


def build_evidence_mapping_row(
    search_id: str,
    doc_id: str,
    item: LimitationEvidence,
    doc: PatentDocument | None,
    doc_hash: str,
    workspace_id: str | None = None,
    user_id: str | None = None,
) -> EvidenceMapping:
    """Builds a fully-provenanced EvidenceMapping row with coordinates and SHA-256 document hash."""
    coords = locate_text_coordinates(item.exact_quote or "", doc) if doc else {}
    return EvidenceMapping(
        search_id=search_id,
        workspace_id=workspace_id,
        user_id=user_id,
        doc_id=doc_id,
        element_id=item.element_id,
        limitation_text=item.limitation_text,
        support_level=item.support_level,
        exact_quote=item.exact_quote,
        passage_location=coords.get("paragraph_number")
        if (item.exact_quote and coords.get("literal_match"))
        else (item.passage_location or coords.get("paragraph_number")),
        verified=bool(coords.get("literal_match", item.verified)) if item.exact_quote else bool(item.verified),
        confidence_score=item.confidence_score,
        rationale=item.rationale,
        char_start=coords.get("char_start", 0),
        char_end=coords.get("char_end", 0),
        section=coords.get("section", "DESCRIPTION") if item.exact_quote else "UNKNOWN",
        paragraph_number=coords.get("paragraph_number", item.passage_location or "N/A")
        if item.exact_quote
        else (item.passage_location or "N/A"),
        literal_match=bool(coords.get("literal_match", False)),
        semantic_similarity=round(item.confidence_score, 2),
        document_hash=doc_hash,
        reviewer_decision="UNREVIEWED",
        provenance={
            "engine_version": "3.0.0-integrity",
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "verification_strategy": "exact_character_substring_alignment",
            "exact_quote_verified": bool(coords.get("literal_match", False)),
            "semantic_relevance_assessed": True,
            "attorney_confirmation_required": True,
            "source_provenance_verified": bool(doc),
            "legal_notice": "Automated technical correspondence. Does not constitute a statutory determination under 35 U.S.C. §§ 102/103. Professional practitioner review required.",
        },
        attorney_review_status="PENDING",
    )


def record_evidence_in_ledger(
    search_id: str,
    doc_id: str,
    evidence_items: list[LimitationEvidence],
    db: Session | None = None,
    workspace_id: str | None = None,
    user_id: str | None = None,
    commit: bool = True,
) -> list[EvidenceMapping]:
    """
    Persists structured evidence mappings into the immutable Evidence Ledger with full coordinates.
    """
    close_db = False
    if db is None:
        db = SessionLocal()
        close_db = True

    try:
        doc = db.query(PatentDocument).filter(PatentDocument.id == doc_id).first()
        doc_hash = compute_document_hash(doc) if doc else "unknown"
        created_records = []

        for item in evidence_items:
            mapping = build_evidence_mapping_row(
                search_id=search_id,
                doc_id=doc_id,
                item=item,
                doc=doc,
                doc_hash=doc_hash,
                workspace_id=workspace_id,
                user_id=user_id,
            )
            db.add(mapping)
            created_records.append(mapping)

        if commit:
            db.commit()
        return created_records
    finally:
        if close_db:
            db.close()


def review_evidence_entry(
    evidence_id: str,
    decision: str,  # HUMAN_VERIFIED, HUMAN_REJECTED, DIRECTLY_SUPPORTING, PARTIALLY_SUPPORTING
    notes: str | None = None,
    user_email: str = "attorney@enterprise.ip",
    db: Session | None = None,
    user_id: str | None = None,
    org_id: str | None = None,
) -> dict[str, Any]:
    """
    Audited human decision recorded in the ledger with non-repudiation audit log.
    """
    close_db = False
    if db is None:
        db = SessionLocal()
        close_db = True

    try:
        mapping = db.query(EvidenceMapping).filter(EvidenceMapping.id == evidence_id).first()
        if not mapping:
            return {"error": "Evidence entry not found", "status": 404}

        old_decision = str(mapping.reviewer_decision or "UNREVIEWED")
        decision_upper = str(decision or "").strip().upper()
        review_status_map = {
            "HUMAN_VERIFIED": "ACCEPTED",
            "DIRECTLY_SUPPORTING": "ACCEPTED",
            "HUMAN_REJECTED": "REJECTED",
            "PARTIALLY_SUPPORTING": "PARTIALLY_SUPPORTING",
            "CONTEXTUALLY_RELEVANT": "MODIFIED",
            "INDIRECT_CITATION": "MODIFIED",
        }
        attorney_status = review_status_map.get(decision_upper, "MODIFIED")

        setattr(mapping, "reviewer_decision", decision_upper)
        setattr(mapping, "attorney_review_status", attorney_status)
        if notes is not None:
            setattr(mapping, "attorney_notes", notes)

        resolved_org_id = org_id
        if resolved_org_id is None and mapping.workspace_id:
            ws = db.query(Workspace).filter(Workspace.id == mapping.workspace_id).first()
            if ws:
                resolved_org_id = ws.org_id

        # Update provenance audit
        prov = dict(mapping.provenance or {})
        prov["human_review"] = {
            "reviewer": user_email,
            "decision": decision_upper,
            "previous_decision": old_decision,
            "timestamp": datetime.datetime.utcnow().isoformat() + "Z",
            "notes": notes,
        }
        setattr(mapping, "provenance", prov)

        # Record system audit log scoped cleanly to org + user
        audit = AuditLog(
            org_id=resolved_org_id,
            user_id=user_id,
            user_email=user_email,
            action="EVIDENCE_INTEGRITY_REVIEW",
            resource_type="EVIDENCE_MAPPING",
            resource_id=evidence_id,
            details={
                "doc_id": mapping.doc_id,
                "element_id": mapping.element_id,
                "old_decision": old_decision,
                "new_decision": decision_upper,
                "attorney_review_status": attorney_status,
                "notes": notes,
            },
        )
        db.add(audit)
        db.commit()

        return {
            "id": mapping.id,
            "doc_id": mapping.doc_id,
            "element_id": mapping.element_id,
            "reviewer_decision": mapping.reviewer_decision,
            "attorney_review_status": mapping.attorney_review_status,
            "attorney_notes": mapping.attorney_notes,
            "updated_at": datetime.datetime.utcnow().isoformat() + "Z",
        }
    finally:
        if close_db:
            db.close()
