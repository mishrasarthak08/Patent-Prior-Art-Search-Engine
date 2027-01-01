"""
Literal quotation verification against canonical source passages.

A quote is *verified* only if it can be resolved to a character span of the canonical passage
text. Matching tolerates differences in whitespace, Unicode compatibility forms, dash and quote
glyphs and letter case (via ``normalize_with_map``) but nothing else: paraphrases, ellipses and
partial words fail. When a quote occurs more than once, the occurrence nearest the claimed offset
is chosen and the number of occurrences is reported.
"""

from __future__ import annotations

from dataclasses import dataclass

from backend.app.retrieval.text import normalize_with_map


@dataclass(frozen=True)
class QuoteVerification:
    verified: bool
    char_start: int | None
    char_end: int | None
    occurrences: int
    exact: bool  # True when the source slice is byte-identical to the quote (no normalisation needed)
    source_text: str | None  # the canonical source slice (what should be displayed)
    reason: str


def verify_quote(quote: str | None, passage_text: str, claimed_start: int | None = None) -> QuoteVerification:
    if not quote or len(quote.strip()) < 3:
        return QuoteVerification(False, None, None, 0, False, None, "empty or too short")
    norm_passage, pmap = normalize_with_map(passage_text)
    norm_quote, _ = normalize_with_map(quote)
    if not norm_quote:
        return QuoteVerification(False, None, None, 0, False, None, "quote has no matchable characters")

    positions: list[int] = []
    i = norm_passage.find(norm_quote)
    while i >= 0:
        positions.append(i)
        i = norm_passage.find(norm_quote, i + 1)
    if not positions:
        return QuoteVerification(False, None, None, 0, False, None, "quote not found in source passage")

    def src_span(pos: int) -> tuple[int, int]:
        return pmap[pos], pmap[pos + len(norm_quote) - 1] + 1

    spans = [src_span(p) for p in positions]
    if claimed_start is not None:
        spans.sort(key=lambda s: (abs(s[0] - claimed_start), s[0]))
    start, end = spans[0]
    source_slice = passage_text[start:end]
    return QuoteVerification(
        verified=True,
        char_start=start,
        char_end=end,
        occurrences=len(spans),
        exact=source_slice == quote,
        source_text=source_slice,
        reason="exact match" if source_slice == quote else "matched after whitespace/Unicode normalisation",
    )
