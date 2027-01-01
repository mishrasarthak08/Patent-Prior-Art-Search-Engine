"""
Numeric constraint extraction and comparison for claim limitations.

A limitation such as "fluoroethylene carbonate in an amount of 2.0 wt% to 8.0 wt%" yields the
constraint [2.0, 8.0] wt%. A candidate passage stating "FEC ... 10 to 15 wt%" for the same unit
produces a CONFLICT; "5 wt%" produces SATISFIED; "1 to 3 wt%" produces OVERLAPS; a passage with
no value in that unit dimension produces NOT_STATED. Units of the same dimension are converted
(nm/µm/mm/cm, mS/cm vs S/cm, etc.).

This is a lexical check on stated values. It does not know which quantity a value refers to when
a passage states several quantities in the same unit, so outcomes are advisory.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from backend.app.retrieval.models import NumericCheck

# unit token -> (dimension, factor to the dimension's base unit)
_UNITS: dict[str, tuple[str, float]] = {
    "wt%": ("mass_fraction", 1.0),
    "mass%": ("mass_fraction", 1.0),
    "mol%": ("molar_fraction", 1.0),
    "vol%": ("volume_fraction", 1.0),
    "%": ("percent", 1.0),
    "nm": ("length", 1e-9),
    "µm": ("length", 1e-6),
    "μm": ("length", 1e-6),
    "um": ("length", 1e-6),
    "mm": ("length", 1e-3),
    "cm": ("length", 1e-2),
    "å": ("length", 1e-10),
    "m2/g": ("specific_area", 1.0),
    "g/cm3": ("density", 1.0),
    "g/cc": ("density", 1.0),
    "mah/g": ("specific_capacity", 1.0),
    "ma/cm2": ("current_density", 1.0),
    "ms/cm": ("conductivity", 1e-3),
    "s/cm": ("conductivity", 1.0),
    "v": ("voltage", 1.0),
    "mv": ("voltage", 1e-3),
    "°c": ("temperature_c", 1.0),
    "mpa": ("pressure", 1e6),
    "gpa": ("pressure", 1e9),
    "kpa": ("pressure", 1e3),
    "ppm": ("ppm", 1.0),
    "h": ("time", 3600.0),
    "min": ("time", 60.0),
}

_NUM = r"(\d+(?:[.,]\d+)?(?:\s*[x×]\s*10\s*\^?\s*-?\s*\d+)?)"
_UNIT_ALT = "|".join(sorted((re.escape(u) for u in _UNITS), key=len, reverse=True))
_UNIT = rf"({_UNIT_ALT})(?![a-z0-9])"


def _canon_unit(raw: str) -> str:
    u = raw.lower().replace(" ", "").replace("²", "2").replace("³", "3").replace("° c", "°c")
    u = u.replace("wt.%", "wt%").replace("mass %", "mass%")
    return u


def _prep(text: str) -> str:
    t = text.replace("\u2212", "-").replace("–", "-").replace("—", "-")
    t = re.sub(r"(?i)\b(?:micrometers?|micrometres?|microns?)\b", "µm", t)
    t = re.sub(r"(?i)\bnanomet(?:er|re)s?\b", "nm", t)
    t = re.sub(r"(?i)\bmillimet(?:er|re)s?\b", "mm", t)
    t = re.sub(r"(?i)\bdegrees?\s*(?:c|celsius)\b", "°c", t)
    t = re.sub(r"(?i)\bwt\s*\.?\s*%", "wt%", t)
    t = re.sub(r"(?i)\bmol\s*%", "mol%", t)
    t = re.sub(r"(?i)\bvol\s*%", "vol%", t)
    t = re.sub(r"(?i)m\s*2\s*/\s*g|m²/g", "m2/g", t)
    t = re.sub(r"(?i)g\s*/\s*cm\s*3|g/cm³", "g/cm3", t)
    t = re.sub(r"(?i)°\s*c\b", "°c", t)
    t = re.sub(r"(?i)\bms\s*/\s*cm\b", "ms/cm", t)
    t = re.sub(r"(?i)\bmah\s*/\s*g\b", "mah/g", t)
    return t.lower()


def _num(raw: str) -> float:
    raw = raw.replace(",", ".").replace(" ", "")
    m = re.match(r"([\d.]+)[x×]10\^?(-?\d+)", raw)
    if m:
        return float(m.group(1)) * 10 ** int(m.group(2))
    return float(raw)


@dataclass
class Quantity:
    text: str
    unit: str
    low: float | None  # in base units
    high: float | None


_RANGE_PATTERNS = [
    # 2.0 wt% to 8.0 wt% | 2.0 to 8.0 wt% | 2.0-8.0 wt% | from 2 to 8 wt% | between 2 and 8 wt%
    re.compile(rf"(?:from\s+|between\s+)?{_NUM}\s*(?:{_UNIT})?\s*(?:to|-|and|~)\s*{_NUM}\s*{_UNIT}"),
]
_LOWER = re.compile(
    rf"(?:at\s+least|not\s+less\s+than|no\s+less\s+than|greater\s+than|more\s+than|above|over|exceeding|>=|≥|>)\s*(?:about\s+)?{_NUM}\s*{_UNIT}"
)
_UPPER = re.compile(
    rf"(?:at\s+most|not\s+more\s+than|no\s+more\s+than|less\s+than|lower\s+than|below|under|up\s+to|<=|≤|<)\s*(?:about\s+)?{_NUM}\s*{_UNIT}"
)
_POINT = re.compile(rf"{_NUM}\s*{_UNIT}")


def extract_quantities(text: str) -> list[Quantity]:
    t = _prep(text)
    found: list[Quantity] = []
    used: list[tuple[int, int]] = []

    def overlaps(s: int, e: int) -> bool:
        return any(not (e <= a or s >= b) for a, b in used)

    for pat in _RANGE_PATTERNS:
        for m in pat.finditer(t):
            unit = _canon_unit(m.group(4))
            if unit not in _UNITS:
                continue
            dim_f = _UNITS[unit][1]
            lo_unit = _canon_unit(m.group(2)) if m.group(2) else unit
            lo_f = _UNITS.get(lo_unit, _UNITS[unit])[1]
            lo, hi = _num(m.group(1)) * lo_f, _num(m.group(3)) * dim_f
            if lo > hi:
                lo, hi = hi, lo
            found.append(Quantity(m.group(0).strip(), unit, lo, hi))
            used.append(m.span())
    for pat, kind in ((_LOWER, "lower"), (_UPPER, "upper")):
        for m in pat.finditer(t):
            if overlaps(*m.span()):
                continue
            unit = _canon_unit(m.group(2))
            if unit not in _UNITS:
                continue
            v = _num(m.group(1)) * _UNITS[unit][1]
            found.append(
                Quantity(m.group(0).strip(), unit, v if kind == "lower" else None, v if kind == "upper" else None)
            )
            used.append(m.span())
    for m in _POINT.finditer(t):
        if overlaps(*m.span()):
            continue
        unit = _canon_unit(m.group(2))
        if unit not in _UNITS:
            continue
        v = _num(m.group(1)) * _UNITS[unit][1]
        found.append(Quantity(m.group(0).strip(), unit, v, v))
        used.append(m.span())
    return found


def _dim(unit: str) -> str:
    return _UNITS[unit][0]


def _relation(claim: Quantity, value: Quantity) -> str:
    c_lo = claim.low if claim.low is not None else float("-inf")
    c_hi = claim.high if claim.high is not None else float("inf")
    v_lo = value.low if value.low is not None else float("-inf")
    v_hi = value.high if value.high is not None else float("inf")
    eps = 1e-12 * max(1.0, abs(c_lo) if c_lo != float("-inf") else 1.0, abs(c_hi) if c_hi != float("inf") else 1.0)
    if v_lo >= c_lo - eps and v_hi <= c_hi + eps:
        return "SATISFIED"
    if v_hi < c_lo - eps or v_lo > c_hi + eps:
        return "CONFLICT"
    return "OVERLAPS"


def check_numeric_constraints(limitation: str, passage: str) -> list[NumericCheck]:
    claim_qs = extract_quantities(limitation)
    if not claim_qs:
        return []
    passage_qs = extract_quantities(passage)
    checks: list[NumericCheck] = []
    for cq in claim_qs:
        same_dim = [pq for pq in passage_qs if _dim(pq.unit) == _dim(cq.unit)]
        if not same_dim:
            outcome = "NOT_STATED"
        else:
            relations = [_relation(cq, pq) for pq in same_dim]
            if "SATISFIED" in relations:
                outcome = "SATISFIED"
            elif "OVERLAPS" in relations:
                outcome = "OVERLAPS"
            else:
                outcome = "CONFLICT"
        f = _UNITS[cq.unit][1]
        checks.append(
            NumericCheck(
                quantity_text=cq.text,
                unit=cq.unit,
                claim_range=(
                    None if cq.low is None else round(cq.low / f, 6),
                    None if cq.high is None else round(cq.high / f, 6),
                ),
                passage_values=[pq.text for pq in same_dim][:6],
                outcome=outcome,  # type: ignore[arg-type]
            )
        )
    return checks
