"""
Corpus persistence: validation, idempotent versioned upserts, provenance and fingerprints.

The relational database is the single source of truth for patent text. Lexical and vector
indexes are derived from it and record the ``corpus_fingerprint`` they were built from, so a
stale index is detected and rebuilt instead of silently serving outdated passages.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import logging
import re
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.db.models import PatentDocument, PatentPassage, utcnow

logger = logging.getLogger(__name__)

VALID_SECTIONS = {"ABSTRACT", "CLAIM", "DESCRIPTION"}
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_REAL_ID_RE = re.compile(r"^(EP|US|WO|JP|CN|KR|DE|FR|GB)\d{4,}")


@dataclass
class LoadStats:
    inserted: int = 0
    updated: int = 0
    unchanged: int = 0
    quarantined: int = 0
    issues: dict[str, list[str]] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {
            "inserted": self.inserted,
            "updated": self.updated,
            "unchanged": self.unchanged,
            "quarantined": self.quarantined,
            "issues": self.issues,
        }


def canonical_content_hash(record: dict[str, Any]) -> str:
    """Hash of the fields that define a document's citable content and metadata."""
    payload = {
        "publication_number": record.get("publication_number"),
        "title": record.get("title"),
        "classification_codes": record.get("classification_codes") or [],
        "publication_date": record.get("publication_date"),
        "priority_date": record.get("priority_date"),
        "passages": [[p.get("section"), p.get("number"), p.get("text")] for p in (record.get("passages") or [])],
    }
    blob = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def validate_record(record: dict[str, Any], expected_status: str) -> list[str]:
    """Returns validation issues. Any issue quarantines the record."""
    issues: list[str] = []
    rid = str(record.get("id") or "")
    if not rid:
        issues.append("missing id")
    if not (record.get("title") or "").strip():
        issues.append("missing title")
    passages = record.get("passages") or []
    if not any(p.get("section") == "CLAIM" for p in passages):
        issues.append("no claims")
    for p in passages:
        if p.get("section") not in VALID_SECTIONS:
            issues.append(f"invalid passage section {p.get('section')!r}")
            break
        if not (p.get("text") or "").strip():
            issues.append("empty passage text")
            break
    numbers = [p.get("number") for p in passages if p.get("section") == "DESCRIPTION" and p.get("number")]
    if len(numbers) != len(set(numbers)):
        issues.append("duplicate description paragraph numbers")
    for key in ("publication_date", "priority_date", "filing_date", "first_publication_date"):
        val = record.get(key)
        if val and not _DATE_RE.match(str(val)):
            issues.append(f"malformed {key}: {val!r}")
    pub, prio = record.get("publication_date"), record.get("priority_date")
    if pub and prio and _DATE_RE.match(pub) and _DATE_RE.match(prio) and prio > pub:
        issues.append("priority date after publication date")
    if expected_status == "AUTHENTIC":
        if not record.get("source_url") or not record.get("source_name"):
            issues.append("authentic record without source provenance")
        if not _REAL_ID_RE.match(rid):
            issues.append("authentic record with non-publication identifier")
    if expected_status == "SYNTHETIC" and _REAL_ID_RE.match(rid):
        # A fabricated record must never carry a real-looking publication number.
        issues.append("synthetic record uses a real publication-number format")
    return issues


def iter_jsonl_gz(path: str | Path) -> Iterator[dict[str, Any]]:
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                yield json.loads(line)


def load_synthetic_fixtures(path: str | Path) -> list[dict[str, Any]]:
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return list(data["records"])


def upsert_records(db: Session, records: Iterable[dict[str, Any]], status: str) -> LoadStats:
    """
    Inserts new documents, re-versions changed ones (content hash differs) and leaves identical
    ones untouched. Safe to run repeatedly and after restarts.
    """
    if status not in {"AUTHENTIC", "SYNTHETIC"}:
        raise ValueError("status must be AUTHENTIC or SYNTHETIC")
    stats = LoadStats()
    existing = {
        row.id: row
        for row in db.execute(select(PatentDocument.id, PatentDocument.content_sha256, PatentDocument.version)).all()
    }
    for record in records:
        rid = str(record.get("id") or "")
        issues = validate_record(record, status)
        content_hash = canonical_content_hash(record)
        final_status = "QUARANTINED" if issues else status
        if issues:
            stats.quarantined += 1
            stats.issues[rid or "<missing id>"] = issues
            if not rid:
                continue
        prior = existing.get(rid)
        if prior is not None and prior.content_sha256 == content_hash:
            stats.unchanged += 1
            continue

        doc = db.get(PatentDocument, rid) if prior is not None else None
        if doc is None:
            doc = PatentDocument(id=rid, version=1)
            db.add(doc)
            stats.inserted += 0 if issues else 1
        else:
            doc.version = (doc.version or 1) + 1
            doc.passages.clear()
            db.flush()
            stats.updated += 0 if issues else 1

        doc.publication_number = record.get("publication_number") or rid
        doc.country = record.get("country") or rid[:2]
        doc.kind = record.get("kind")
        doc.language = record.get("language")
        doc.title = _title_case(record.get("title") or "(untitled)")
        doc.abstract = record.get("abstract")
        doc.classification_codes = list(record.get("classification_codes") or [])
        doc.classification_scheme = record.get("classification_scheme") or "IPC"
        doc.publication_date = record.get("publication_date")
        doc.first_publication_date = record.get("first_publication_date")
        doc.filing_date = record.get("filing_date")
        doc.priority_date = record.get("priority_date")
        doc.application_number = record.get("application_number")
        doc.family_id = record.get("family_key")
        doc.applicants = list(record.get("applicants") or [])
        doc.inventors = list(record.get("inventors") or [])
        doc.citations = list(record.get("citations") or [])
        doc.verification_status = final_status
        doc.source_name = record.get("source_name")
        doc.source_url = record.get("source_url")
        doc.retrieved_at = record.get("retrieved_at")
        doc.content_sha256 = content_hash
        doc.source_sha256 = record.get("content_sha256")
        doc.parser_version = record.get("parser_version")
        doc.validation_issues = issues
        doc.updated_at = utcnow()
        for seq, p in enumerate(record.get("passages") or []):
            doc.passages.append(
                PatentPassage(
                    id=f"{rid}:{seq}",
                    doc_id=rid,
                    seq=seq,
                    section=p.get("section") or "DESCRIPTION",
                    number=p.get("number"),
                    heading=(p.get("heading") or None) and str(p.get("heading"))[:500],
                    text=p.get("text") or "",
                )
            )
    db.commit()
    return stats


def _title_case(title: str) -> str:
    """EP bibliographic titles are all caps; present them in sentence case without altering words."""
    t = " ".join(title.split())
    if t.isupper():
        t = t.lower()
        t = t[:1].upper() + t[1:]
    return t


def corpus_fingerprint(db: Session, statuses: tuple[str, ...] = ("AUTHENTIC",)) -> str:
    rows = db.execute(
        select(PatentDocument.id, PatentDocument.content_sha256)
        .where(PatentDocument.verification_status.in_(statuses))
        .order_by(PatentDocument.id)
    ).all()
    h = hashlib.sha256()
    for rid, chash in rows:
        h.update(f"{rid}:{chash}\n".encode())
    return h.hexdigest()


def load_corpus_into_db(db: Session, corpus_path: str | None, fixtures_path: str | None) -> dict[str, Any]:
    """Startup hook: loads the committed authentic corpus snapshot and (optionally) synthetic fixtures."""
    report: dict[str, Any] = {}
    if corpus_path:
        if Path(corpus_path).exists():
            report["authentic"] = upsert_records(db, iter_jsonl_gz(corpus_path), "AUTHENTIC").as_dict()
        else:
            report["authentic"] = {"error": f"corpus file not found: {corpus_path}"}
            logger.error("corpus file not found", extra={"path": corpus_path})
    if fixtures_path:
        report["synthetic"] = upsert_records(db, load_synthetic_fixtures(fixtures_path), "SYNTHETIC").as_dict()
    return report
