"""
In-memory corpus snapshot and field-weighted BM25 index.

The snapshot is built from the database (the source of truth) and is immutable; a reload
creates a new snapshot and swaps it atomically. ``passes_filters`` is the single definition of
filter semantics; dense retrieval applies the same predicate after its Qdrant pre-filter, so
the two retrieval paths can never disagree about which documents are eligible.
"""

from __future__ import annotations

import math
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field

from rank_bm25 import BM25Okapi
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.app.corpus.store import corpus_fingerprint
from backend.app.db.models import PatentDocument
from backend.app.retrieval.models import SearchFilters, normalize_classification
from backend.app.retrieval.text import tokenize

# Field weights (term repetition, BM25F-style approximation). Fixed a priori; not tuned on the test queries.
FIELD_WEIGHTS = {"title": 3, "abstract": 2, "CLAIM": 2, "DESCRIPTION": 1}


@dataclass(frozen=True)
class PassageRef:
    id: str
    doc_id: str
    seq: int
    section: str
    number: str | None
    text: str

    @property
    def label(self) -> str:
        if self.section == "ABSTRACT":
            return "Abstract"
        if self.section == "CLAIM":
            return f"Claim {self.number}" if self.number else "Claim"
        return f"[{self.number}]" if self.number else "Description"


@dataclass
class DocRecord:
    id: str
    publication_number: str
    title: str
    country: str
    kind: str | None
    publication_date: str | None
    priority_date: str | None
    classification_codes: list[str]
    family_id: str
    applicants: list[str]
    verification_status: str
    source_url: str | None
    abstract: str | None
    content_sha256: str
    citation_ids: list[str]
    passages: list[PassageRef] = field(default_factory=list)
    # Earliest publication of this application (e.g. the A1 date for a B1 record). Prior-art and
    # date filters use it, because a granted patent was already public from its A publication.
    first_publication_date: str | None = None

    @property
    def effective_date(self) -> str | None:
        return self.first_publication_date or self.publication_date

    @property
    def class_prefixes(self) -> set[str]:
        out: set[str] = set()
        for code in self.classification_codes:
            c = normalize_classification(code)
            for i in range(1, len(c) + 1):
                out.add(c[:i])
        return out


def passes_filters(doc: DocRecord, filters: SearchFilters | None) -> bool:
    if filters is None:
        return True
    if doc.id in filters.exclude_doc_ids:
        return False
    if filters.classification_prefixes:
        prefixes = doc.class_prefixes
        if not any(p in prefixes for p in filters.classification_prefixes):
            return False
    if filters.jurisdictions and doc.country not in filters.jurisdictions:
        return False
    pub = doc.effective_date
    if filters.published_from and (not pub or pub < filters.published_from):
        return False
    if filters.published_to and (not pub or pub > filters.published_to):
        return False
    if filters.prior_art_cutoff and (not pub or pub >= filters.prior_art_cutoff):
        return False
    return True


class CorpusSnapshot:
    def __init__(self, docs: list[DocRecord], fingerprint: str) -> None:
        self.docs = {d.id: d for d in docs}
        self.doc_ids = sorted(self.docs)  # deterministic order
        self.fingerprint = fingerprint
        self.passages = {p.id: p for d in docs for p in d.passages}

        # Tokenise every passage once; reuse for document-level BM25 and passage-level statistics.
        self._passage_tokens: dict[str, list[str]] = {pid: tokenize(p.text) for pid, p in self.passages.items()}
        df: Counter[str] = Counter()
        for toks in self._passage_tokens.values():
            df.update(set(toks))

        # Document-level BM25 with field weighting.
        corpus_tokens: list[list[str]] = []
        for doc_id in self.doc_ids:
            d = self.docs[doc_id]
            doc_toks: list[str] = tokenize(d.title) * FIELD_WEIGHTS["title"]
            for p in d.passages:
                w = FIELD_WEIGHTS["abstract"] if p.section == "ABSTRACT" else FIELD_WEIGHTS[p.section]
                doc_toks += self._passage_tokens[p.id] * w
            corpus_tokens.append(doc_toks)
        self._bm25 = BM25Okapi(corpus_tokens) if corpus_tokens else None

        n = max(len(self.passages), 1)
        self.passage_idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in df.items()}
        self.default_idf = math.log(1 + (n + 0.5) / 0.5)

        # Family groups for collapsing.
        self.families: dict[str, list[str]] = {}
        for d in docs:
            self.families.setdefault(d.family_id, []).append(d.id)
        for members in self.families.values():
            members.sort()

    def __len__(self) -> int:
        return len(self.docs)

    def idf(self, term: str) -> float:
        return self.passage_idf.get(term, self.default_idf)

    def passage_tokens(self, passage_id: str) -> list[str]:
        return self._passage_tokens.get(passage_id, [])

    def lexical_search(self, query: str, k: int, filters: SearchFilters | None) -> list[tuple[str, float]]:
        """Returns up to k (doc_id, bm25_score) with score > 0, ordered by (-score, doc_id)."""
        if self._bm25 is None:
            return []
        q = tokenize(query)
        if not q:
            return []
        scores = self._bm25.get_scores(q)
        ranked = sorted(
            ((self.doc_ids[i], float(s)) for i, s in enumerate(scores) if s > 0),
            key=lambda x: (-x[1], x[0]),
        )
        out: list[tuple[str, float]] = []
        for doc_id, score in ranked:
            if passes_filters(self.docs[doc_id], filters):
                out.append((doc_id, round(score, 6)))
                if len(out) >= k:
                    break
        return out

    def eligible(self, filters: SearchFilters | None) -> Iterable[DocRecord]:
        return (self.docs[i] for i in self.doc_ids if passes_filters(self.docs[i], filters))


def load_snapshot(db: Session, statuses: tuple[str, ...]) -> CorpusSnapshot:
    rows = (
        db.execute(
            select(PatentDocument)
            .where(PatentDocument.verification_status.in_(statuses))
            .options(selectinload(PatentDocument.passages))
            .order_by(PatentDocument.id)
        )
        .scalars()
        .all()
    )
    docs: list[DocRecord] = []
    for r in rows:
        docs.append(
            DocRecord(
                id=r.id,
                publication_number=r.publication_number,
                title=r.title,
                country=r.country,
                kind=r.kind,
                publication_date=r.publication_date,
                first_publication_date=r.first_publication_date,
                priority_date=r.priority_date,
                classification_codes=list(r.classification_codes or []),
                family_id=r.family_id or f"DOC:{r.id}",
                applicants=list(r.applicants or []),
                verification_status=r.verification_status,
                source_url=r.source_url,
                abstract=r.abstract,
                content_sha256=r.content_sha256,
                citation_ids=[
                    c.get("id") for c in (r.citations or []) if c.get("source") == "examiner" and c.get("id")
                ],
                passages=[
                    PassageRef(id=p.id, doc_id=r.id, seq=p.seq, section=p.section, number=p.number, text=p.text)
                    for p in r.passages
                ],
            )
        )
    return CorpusSnapshot(docs, corpus_fingerprint(db, statuses))
