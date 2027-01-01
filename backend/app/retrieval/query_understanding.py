"""
Claim decomposition into atomic limitations with exact source offsets.

Rule-based decomposition (default, local, deterministic) derives every element as a slice of
the submitted claim, so ``raw_claim[start_char:end_char] == element.text`` always holds.

An optional LLM decomposition is accepted only if *every* limitation it returns can be located
verbatim in the claim (after whitespace/Unicode normalisation); otherwise it is discarded and
the rule-based result is used. This keeps offsets exact regardless of provider behaviour.
"""

from __future__ import annotations

import logging
import re

from backend.app.privacy.policy import ExternalAIBlocked, PrivacyPolicy
from backend.app.providers.external import DECOMPOSE_PROMPT, HYDE_PROMPT, GeminiClient, ProviderError, parse_json_object
from backend.app.retrieval.models import ClaimElement, DecomposedClaim
from backend.app.retrieval.text import content_terms, normalize_with_map

logger = logging.getLogger(__name__)

_TRANSITIONS = [
    r"characteri[sz]ed\s+in\s+that",
    r"consisting\s+essentially\s+of",
    r"consisting\s+of",
    r"comprising",
    r"which\s+comprises",
    r"comprises",
    r"including",
    r"having",
]
_TRANSITION_RE = re.compile(r"\b(" + "|".join(_TRANSITIONS) + r")\b\s*:?", re.I)
_CLAIM_NUMBER_RE = re.compile(r"^\s*(?:claim\s*)?\d+\s*[.)]\s*", re.I)
_UNIT_RE = re.compile(
    r"\d(?:[\d.,]*)\s*(?:wt\s*%|mol\s*%|vol\s*%|%|nm|µm|um|μm|mm|cm|m2/g|m²/g|g/cm3|mah/g|ma/cm2|ms/cm|s/cm|v|mv|°c|k|mpa|gpa|ppm|hz|khz|mhz|ghz|°|å|g|kg|mg|ml|l|h|min|s)(?![a-z0-9])",
    re.I,
)
_COMPOSITION_HINTS = re.compile(
    r"\b(oxide|sulfide|carbonate|fluoride|phosphate|polymer|copolymer|binder|electrolyte|salt|solvent|alloy|"
    r"lithium|sodium|nickel|cobalt|manganese|silicon|graphite|carbon|li[A-Z0-9]|formula)\b",
    re.I,
)
_FUNCTIONAL_HINTS = re.compile(
    r"\b(configured to|adapted to|operable to|arranged to|so as to|capable of|for \w+ing)\b", re.I
)
_ENUM_RE = re.compile(r"(?:(?<=\s)|(?<=,)|^)\(\s*(?:[A-Za-z]|[ivx]{1,4}|\d{1,2})\s*\)\s*")


def _trim_span(text: str, start: int, end: int) -> tuple[int, int]:
    strip = " \t\r\n,;:."
    while start < end and text[start] in strip:
        start += 1
    while end > start and text[end - 1] in strip:
        end -= 1
    # drop leading conjunctions
    m = re.match(r"(?:and|or|wherein|whereby|further)\b[\s,]*", text[start:end], re.I)
    if m and end - start - m.end() > 8 and m.group(0).strip().lower() in {"and", "or"}:
        start += m.end()
    return start, end


def _split_top_level(text: str, start: int, end: int, method_claim: bool = False) -> list[tuple[int, int]]:
    """Splits text[start:end] at top-level separators (outside parentheses/brackets)."""
    spans: list[tuple[int, int]] = []
    depth = 0
    seg_start = start
    i = start
    while i < end:
        ch = text[i]
        if ch in "([{":
            depth += 1
        elif ch in ")]}":
            depth = max(0, depth - 1)
        elif depth == 0:
            cut_len = 0
            if ch in ";\n":
                cut_len = 1
            elif ch == ",":
                rest = text[i + 1 : end]
                m = re.match(r"\s*(?:and\s+)?(?:wherein|whereby|such that)\b", rest, re.I) or re.match(
                    r"\s*and\s+(?:a|an|the|at least|one or more)\b", rest, re.I
                )
                if not m and method_claim:
                    m = re.match(r"\s*(?:and\s+|then\s+)?[a-z]+ing\b", rest, re.I)
                if m:
                    cut_len = 1
            if cut_len:
                spans.append((seg_start, i))
                seg_start = i + cut_len
        i += 1
    spans.append((seg_start, end))
    return spans


def _split_enumerations(text: str, start: int, end: int) -> list[tuple[int, int]]:
    """Splits '(A) ..., (B) ..., (C) ...' style enumerations when at least two markers are present."""
    segment = text[start:end]
    markers = [m for m in _ENUM_RE.finditer(segment)]
    if len(markers) < 2:
        return [(start, end)]
    spans = []
    first = markers[0].start()
    if segment[:first].strip(" ,;:"):
        spans.append((start, start + first))
    for idx, m in enumerate(markers):
        s = start + m.end()
        e = start + (markers[idx + 1].start() if idx + 1 < len(markers) else len(segment))
        spans.append((s, e))
    return spans


def _element_type(text: str, method_claim: bool) -> str:
    if _UNIT_RE.search(text):
        return "numeric"
    if method_claim and re.match(r"^\s*[a-z]+ing\b", text, re.I):
        return "method_step"
    if _FUNCTIONAL_HINTS.search(text):
        return "functional"
    if _COMPOSITION_HINTS.search(text):
        return "compositional"
    return "structural"


def rule_based_decompose(raw_claim: str) -> DecomposedClaim:
    text = raw_claim
    m_num = _CLAIM_NUMBER_RE.match(text)
    body_start = m_num.end() if m_num else 0

    preamble = None
    pre_s = pre_e = None
    transition = None
    m = _TRANSITION_RE.search(text, body_start)
    if m and m.start() - body_start <= 400:
        pre_s, pre_e = _trim_span(text, body_start, m.start())
        preamble = text[pre_s:pre_e] or None
        transition = re.sub(r"\s+", " ", m.group(1)).lower()
        body_start = m.end()

    method_claim = bool(preamble and re.search(r"\b(method|process|use)\b", preamble, re.I))
    raw_spans: list[tuple[int, int]] = []
    for s, e in _split_top_level(text, body_start, len(text), method_claim):
        raw_spans.extend(_split_enumerations(text, s, e))

    elements: list[ClaimElement] = []
    for s, e in raw_spans:
        s, e = _trim_span(text, s, e)
        if e - s < 4 or not re.search(r"[A-Za-z]{3}", text[s:e]):
            continue
        if re.fullmatch(r"(?:and|or|wherein|whereby|such that|further)", text[s:e].strip(), re.I):
            continue
        seg = text[s:e]
        elements.append(
            ClaimElement(
                element_id=f"E{len(elements) + 1}",
                text=seg,
                element_type=_element_type(seg, method_claim),  # type: ignore[arg-type]
                start_char=s,
                end_char=e,
                offsets_verified=text[s:e] == seg,
                key_terms=content_terms(seg)[:12],
            )
        )
    if not elements:
        s, e = _trim_span(text, body_start if body_start < len(text) else 0, len(text))
        elements.append(
            ClaimElement(
                element_id="E1",
                text=text[s:e],
                start_char=s,
                end_char=e,
                offsets_verified=True,
                key_terms=content_terms(text[s:e])[:12],
            )
        )
    return DecomposedClaim(
        raw_claim=raw_claim,
        preamble=preamble,
        preamble_start=pre_s,
        preamble_end=pre_e,
        transition=transition,
        elements=elements,
        method="rule_based",
    )


def locate_verbatim(haystack: str, needle: str, start_hint: int = 0) -> tuple[int, int] | None:
    """Finds needle in haystack tolerant to whitespace/Unicode differences; returns source offsets."""
    nh, hmap = normalize_with_map(haystack)
    nn, _ = normalize_with_map(needle)
    if not nn:
        return None
    hint_norm = next((i for i, src in enumerate(hmap) if src >= start_hint), 0)
    idx = nh.find(nn, hint_norm)
    if idx < 0:
        idx = nh.find(nn)
    if idx < 0:
        return None
    return hmap[idx], hmap[idx + len(nn) - 1] + 1


class ClaimAnalyzer:
    def __init__(self, gemini: GeminiClient | None) -> None:
        self.gemini = gemini

    def decompose(self, raw_claim: str, policy: PrivacyPolicy) -> tuple[DecomposedClaim, str, str | None]:
        """Returns (claim, provider_label, note)."""
        if self.gemini is None:
            return rule_based_decompose(raw_claim), "rule_based", "LLM decomposition not configured"
        if not policy.allow_external_ai:
            return rule_based_decompose(raw_claim), "rule_based", "external AI blocked by privacy policy"
        try:
            data = parse_json_object(self.gemini.generate(policy, DECOMPOSE_PROMPT + raw_claim, json_mode=True))
            limitations = [str(x) for x in data.get("limitations", []) if str(x).strip()]
            if not limitations:
                raise ValueError("no limitations returned")
            elements: list[ClaimElement] = []
            cursor = 0
            for lim in limitations:
                span = locate_verbatim(raw_claim, lim, cursor)
                if span is None:
                    raise ValueError("LLM limitation is not a verbatim span of the claim")
                s, e = span
                cursor = e
                seg = raw_claim[s:e]
                elements.append(
                    ClaimElement(
                        element_id=f"E{len(elements) + 1}",
                        text=seg,
                        element_type=_element_type(seg, False),  # type: ignore[arg-type]
                        start_char=s,
                        end_char=e,
                        offsets_verified=True,
                        key_terms=content_terms(seg)[:12],
                    )
                )
            pre = str(data.get("preamble") or "") or None
            pre_span = locate_verbatim(raw_claim, pre) if pre else None
            return (
                DecomposedClaim(
                    raw_claim=raw_claim,
                    preamble=raw_claim[pre_span[0] : pre_span[1]] if pre_span else None,
                    preamble_start=pre_span[0] if pre_span else None,
                    preamble_end=pre_span[1] if pre_span else None,
                    transition=str(data.get("transition") or "") or None,
                    elements=elements,
                    method="llm",
                ),
                GeminiClient.provider,
                None,
            )
        except ExternalAIBlocked:
            raise
        except (ProviderError, ValueError, KeyError) as exc:
            logger.warning("LLM decomposition rejected; using rule-based", extra={"reason": str(exc)})
            return rule_based_decompose(raw_claim), "rule_based", f"LLM decomposition rejected: {exc}"

    def hyde(self, element: ClaimElement, policy: PrivacyPolicy) -> str | None:
        if self.gemini is None or not policy.allow_external_ai:
            return None
        try:
            return self.gemini.generate(policy, HYDE_PROMPT + element.text, temperature=0.0).strip() or None
        except ProviderError:
            return None
