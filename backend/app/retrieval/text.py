"""
Patent-aware text utilities shared by lexical retrieval, evidence analysis and quote verification.

Tokenisation keeps chemical formulas, decimals and hyphenated compounds intact
("LiNi0.8Co0.1Mn0.1O2", "PVDF-HFP", "Li6PS5Cl") and additionally emits the parts of hyphenated
compounds so "silicon-carbon composite" matches "silicon and carbon". A conservative plural
stemmer folds "electrodes" -> "electrode" and "batteries" -> "battery".

``normalize_with_map`` produces a match-friendly string (NFKC, case-folded, unified dashes and
quotes, collapsed whitespace) together with a map from each normalised character back to its
index in the original text, so a match found in normalised space resolves to exact offsets in
the canonical source.
"""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache

PATENT_STOPWORDS = frozenset(
    """
    a an the and or of to in on at by for from with as is are was were be been being has have had
    this that these those which wherein whereby said such thereof therein thereby thereto it its
    comprising comprises comprise comprised including includes include consisting consists
    having has configured adapted operable arranged provided disposed further least one more
    each any all other first second third plurality claim claims according embodiment embodiments
    example examples present invention disclosure described method device system apparatus
    via between than not no
    """.split()
)

_DASHES = dict.fromkeys(map(ord, "\u2010\u2011\u2012\u2013\u2014\u2015\u2212\ufe63\uff0d"), "-")
_QUOTES = {
    ord("\u2018"): "'",
    ord("\u2019"): "'",
    ord("\u201a"): "'",
    ord("\u201b"): "'",
    ord("\u201c"): '"',
    ord("\u201d"): '"',
    ord("\u201e"): '"',
    ord("\u00b4"): "'",
}
_TOKEN_RE = re.compile(r"[a-z0-9]+(?:[.\-/][a-z0-9]+)*")


@lru_cache(maxsize=8192)
def _fold_char(ch: str) -> str:
    ch = unicodedata.normalize("NFKC", ch)
    return ch.translate(_DASHES).translate(_QUOTES).casefold()


def normalize_with_map(text: str) -> tuple[str, list[int]]:
    """Returns (normalised_text, index_map) where index_map[i] is the source index of normalised char i."""
    out: list[str] = []
    index_map: list[int] = []
    prev_space = True
    for i, ch in enumerate(text):
        folded = _fold_char(ch)
        for f in folded:
            if f.isspace():
                if prev_space:
                    continue
                out.append(" ")
                index_map.append(i)
                prev_space = True
            else:
                out.append(f)
                index_map.append(i)
                prev_space = False
    while out and out[-1] == " ":
        out.pop()
        index_map.pop()
    return "".join(out), index_map


_WS_RE = re.compile(r"\s+")


def normalize(text: str) -> str:
    """Fast whole-string normalisation (no offset map); used for indexing and term matching."""
    folded = unicodedata.normalize("NFKC", text).translate(_DASHES).translate(_QUOTES).casefold()
    return _WS_RE.sub(" ", folded).strip()


def _stem(token: str) -> str:
    if len(token) <= 4 or any(c.isdigit() for c in token):
        return token
    if token.endswith("ies") and len(token) > 5:
        return token[:-3] + "y"
    if token.endswith(("sses", "xes", "ches", "shes")):
        return token[:-2]
    if token.endswith("s") and not token.endswith(("ss", "us", "is", "ous")):
        return token[:-1]
    return token


def tokenize(text: str, *, keep_stopwords: bool = False, expand_compounds: bool = True) -> list[str]:
    if not text:
        return []
    norm = normalize(text)
    tokens: list[str] = []
    for raw in _TOKEN_RE.findall(norm):
        tok = raw.strip(".-/")
        if not tok:
            continue
        if not keep_stopwords and tok in PATENT_STOPWORDS:
            continue
        if len(tok) == 1 and not tok.isdigit():
            continue
        tokens.append(_stem(tok))
        if expand_compounds and ("-" in tok or "/" in tok):
            for part in re.split(r"[-/]", tok):
                if len(part) > 1 and part not in PATENT_STOPWORDS and not part.isdigit():
                    tokens.append(_stem(part))
    return tokens


def content_terms(text: str) -> list[str]:
    """Distinct, order-preserving content terms of a claim limitation (no compound expansion)."""
    seen: dict[str, None] = {}
    for t in tokenize(text, expand_compounds=False):
        if t.isdigit():
            continue
        seen.setdefault(t, None)
    return list(seen)


def sentence_spans(text: str) -> list[tuple[int, int]]:
    """Character spans of sentences/clauses. Decimal points inside numbers do not split."""
    spans: list[tuple[int, int]] = []
    start = 0
    n = len(text)
    i = 0
    while i < n:
        ch = text[i]
        boundary = False
        if ch in ";!?\n":
            boundary = True
        elif ch == ".":
            nxt = text[i + 1] if i + 1 < n else " "
            prv = text[i - 1] if i > 0 else " "
            if not (prv.isdigit() and nxt.isdigit()) and (nxt.isspace() or i + 1 == n):
                # avoid splitting common abbreviations
                tail = text[max(0, i - 4) : i].lower()
                if not tail.endswith(("e.g", "i.e", "fig", "no", "approx", "ca", "wt", "vol", "ex")):
                    boundary = True
        if boundary:
            end = i + 1
            if text[start:end].strip():
                spans.append(_trim(text, start, end))
            start = end
        i += 1
    if start < n and text[start:].strip():
        spans.append(_trim(text, start, n))
    return spans


def _trim(text: str, start: int, end: int) -> tuple[int, int]:
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return start, end
