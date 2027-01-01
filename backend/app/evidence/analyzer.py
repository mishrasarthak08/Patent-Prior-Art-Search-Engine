"""
Element-level evidence analysis: limitation x candidate document -> EvidenceItem.

1. Passage localisation. Every canonical passage of the document (abstract, each claim, each
   numbered description paragraph) is scored by IDF-weighted coverage of the limitation's
   content terms. When the local embedding index is available, the passage's cosine similarity
   to the limitation is added with a small weight to break lexical ties
   (``analysis_method = lexical_dense_localization``).
2. Quote extraction. Within the best passage the shortest window of up to two sentences that
   covers the most term weight is cut *from the source string*, so the quote, ``passage_id``,
   ``char_start`` and ``char_end`` are exact by construction and re-verified with ``verify_quote``.
3. Numeric checks on the selected passage (see ``evidence.numeric``).
4. Classification into match-strength bands. These are heuristic signals to prioritise human
   review; they are not findings of disclosure, anticipation or obviousness:

   STRONG_MATCH   >= 85 % of term weight in one passage and no unresolved numeric constraint
   CONFLICT       a stated value in the same unit contradicts the limitation's range
   PARTIAL_MATCH  >= 60 % of term weight, or a strong match with a numeric value not stated
   WEAK_MATCH     >= 30 % of term weight
   NO_MATCH       otherwise (no quote is shown)

The thresholds were fixed before evaluation and are not tuned on the benchmark.
"""

from __future__ import annotations

from collections.abc import Mapping

from backend.app.evidence.numeric import check_numeric_constraints
from backend.app.evidence.verify import verify_quote
from backend.app.retrieval.corpus_index import CorpusSnapshot, DocRecord, PassageRef
from backend.app.retrieval.models import ClaimElement, EvidenceItem
from backend.app.retrieval.text import content_terms, sentence_spans, tokenize

STRONG, PARTIAL, WEAK = 0.85, 0.60, 0.30
DENSE_WEIGHT = 0.25
MAX_QUOTE_CHARS = 600


def _covered(terms: list[str], tokens: set[str]) -> list[str]:
    return [t for t in terms if t in tokens]


def _weight(terms: list[str], snapshot: CorpusSnapshot) -> float:
    return sum(snapshot.idf(t) for t in terms)


def best_window(passage: PassageRef, terms: list[str], snapshot: CorpusSnapshot) -> tuple[int, int]:
    text = passage.text
    if len(text) <= 320:
        return 0, len(text)
    spans = sentence_spans(text) or [(0, len(text))]
    best: tuple[float, int, int, int] | None = None  # (weight, -length, start, end)
    for i in range(len(spans)):
        for j in range(i, min(i + 2, len(spans))):
            s, e = spans[i][0], spans[j][1]
            if e - s > MAX_QUOTE_CHARS and j > i:
                continue
            w = _weight(_covered(terms, set(tokenize(text[s:e]))), snapshot)
            key = (w, -(e - s), -s, e)
            if best is None or key > best:
                best = key
    assert best is not None
    s, e = -best[2], best[3]
    if e - s > MAX_QUOTE_CHARS:
        e = s + MAX_QUOTE_CHARS
        while e > s and not text[e - 1].isspace():
            e -= 1
        e = e - 1 if e > s else s + MAX_QUOTE_CHARS
    return s, e


def analyze_element(
    element: ClaimElement,
    doc: DocRecord,
    snapshot: CorpusSnapshot,
    dense_passage_scores: Mapping[str, float] | None = None,
) -> EvidenceItem:
    terms = content_terms(element.text)
    if not doc.passages:
        return EvidenceItem(
            element_id=element.element_id,
            limitation_text=element.text,
            support_level="UNAVAILABLE",
            analysis_method="unavailable",
            document_sha256=doc.content_sha256,
            rationale="The document has no canonical text in the corpus.",
        )
    if not terms:
        return EvidenceItem(
            element_id=element.element_id,
            limitation_text=element.text,
            support_level="UNAVAILABLE",
            analysis_method="unavailable",
            document_sha256=doc.content_sha256,
            rationale="The limitation has no content terms to analyse.",
        )

    total = _weight(terms, snapshot) or 1.0
    doc_tokens: set[str] = set()
    best: tuple[float, float, int, PassageRef] | None = None
    for p in doc.passages:
        toks = set(snapshot.passage_tokens(p.id))
        doc_tokens |= toks
        cov = _weight(_covered(terms, toks), snapshot) / total
        dense = float(dense_passage_scores.get(p.id, 0.0)) if dense_passage_scores else 0.0
        key = (cov + DENSE_WEIGHT * dense, cov, -p.seq, p)
        if best is None or key[:3] > best[:3]:
            best = key
    assert best is not None
    _, coverage, _, passage = best
    passage_tokens = set(snapshot.passage_tokens(passage.id))
    matched = _covered(terms, passage_tokens)
    missing_in_passage = [t for t in terms if t not in passage_tokens]
    missing_in_doc = [t for t in terms if t not in doc_tokens]

    numeric = check_numeric_constraints(element.text, passage.text)
    outcomes = {c.outcome for c in numeric}

    if coverage >= STRONG and not (outcomes & {"NOT_STATED", "CONFLICT", "OVERLAPS"}):
        level = "STRONG_MATCH"
    elif "CONFLICT" in outcomes and coverage >= 0.5:
        level = "CONFLICT"
    elif coverage >= PARTIAL:
        level = "PARTIAL_MATCH"
    elif coverage >= WEAK:
        level = "WEAK_MATCH"
    else:
        level = "NO_MATCH"

    method = "lexical_dense_localization" if dense_passage_scores else "lexical_coverage"
    quote = None
    q_start = q_end = None
    verified = False
    if level != "NO_MATCH":
        s, e = best_window(passage, terms, snapshot)
        quote = passage.text[s:e]
        check = verify_quote(quote, passage.text, s)
        verified = check.verified and check.char_start == s and check.char_end == e
        q_start, q_end = (s, e) if verified else (None, None)
        if not verified:  # defensive: never display an unverifiable quote
            quote = None

    parts = [
        f"{round(coverage * 100)}% of the limitation's term weight occurs in {passage.label}"
        if level != "NO_MATCH"
        else f"No single passage covers more than {round(coverage * 100)}% of the limitation's term weight"
    ]
    if matched and level != "NO_MATCH":
        parts.append("matched: " + ", ".join(matched[:10]))
    if missing_in_passage:
        parts.append("not in this passage: " + ", ".join(missing_in_passage[:10]))
    if missing_in_doc:
        parts.append("absent from the whole document: " + ", ".join(missing_in_doc[:10]))
    for c in numeric:
        if c.outcome == "NOT_STATED":
            parts.append(f"numeric constraint '{c.quantity_text}' is not stated in this passage")
        else:
            parts.append(
                f"numeric constraint '{c.quantity_text}': {c.outcome.lower()} ({'; '.join(c.passage_values[:3])})"
            )
    parts.append("automated lexical signal for reviewer triage, not a determination of disclosure")

    return EvidenceItem(
        element_id=element.element_id,
        limitation_text=element.text,
        support_level=level,  # type: ignore[arg-type]
        analysis_method=method,  # type: ignore[arg-type]
        quote=quote,
        quote_verified=verified,
        passage_id=passage.id if level != "NO_MATCH" else None,
        section=passage.section if level != "NO_MATCH" else None,  # type: ignore[arg-type]
        passage_number=passage.number if level != "NO_MATCH" else None,
        passage_label=passage.label if level != "NO_MATCH" else None,
        char_start=q_start,
        char_end=q_end,
        document_sha256=doc.content_sha256,
        score=round(coverage, 4),
        matched_terms=matched,
        missing_terms=missing_in_passage,
        numeric_checks=numeric,
        rationale="; ".join(parts) + ".",
    )
