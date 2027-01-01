"""
Parser for EPO "ep-patent-document" XML (European Publication Server, DTD v1.5+).

Produces a canonical, source-faithful record:

* claims and description are kept as an ordered list of *passages*, each carrying the
  paragraph number or claim number printed in the publication, so evidence can be cited
  with the exact coordinates a practitioner would use ("[0023]", "claim 4");
* inline markup is flattened deterministically (``LiPF<sub>6</sub>`` -> ``LiPF6``) so
  chemical formulas and units survive tokenisation;
* examiner citations are read from the B1 bibliographic field B561 and, for A1
  documents with an XML search report, from ``srep-citations`` (with X/Y/A category).

The parser never invents data: missing fields stay ``None``/empty.
"""

from __future__ import annotations

import hashlib
import re
import xml.etree.ElementTree as ET  # noqa: S405 - types only; parsing uses defusedxml
from dataclasses import asdict, dataclass, field
from typing import Any

from defusedxml.ElementTree import fromstring as safe_fromstring

PARSER_VERSION = "epo-xml-1.1"

_WS = re.compile(r"[ \t\r\f\v]+")
_MULTI_NL = re.compile(r"\n\s*\n+")

# Elements whose content is not running text of the disclosure.
_SKIP_TAGS = {"tables", "table", "maths", "chemistry", "img", "figref-placeholder", "doc-page"}


@dataclass
class Passage:
    """One citable unit of a patent document."""

    section: str  # ABSTRACT | CLAIM | DESCRIPTION
    number: str | None  # "0023" for description paragraphs, "4" for claims, None for abstract
    text: str
    heading: str | None = None


@dataclass
class Citation:
    id: str  # normalised publication id, e.g. EP1234567, US20050046887, WO2008149539
    raw: str
    category: str | None = None  # X / Y / A ... when the search report provides it
    source: str = "examiner"  # examiner | applicant
    passages: str | None = None  # examiner's cited passage text, e.g. "paragraph [0115] - [0120]"


@dataclass
class EpoDocument:
    id: str
    publication_number: str
    country: str
    doc_number: str
    kind: str
    language: str
    title: str | None
    abstract: str | None
    passages: list[Passage] = field(default_factory=list)
    classification_codes: list[str] = field(default_factory=list)
    classification_scheme: str = "IPC"
    publication_date: str | None = None  # date of *this* publication (A or B)
    first_publication_date: str | None = None  # B430/B140 of the earliest A publication
    filing_date: str | None = None
    priority_date: str | None = None
    priority_claims: list[str] = field(default_factory=list)
    application_number: str | None = None
    applicants: list[str] = field(default_factory=list)
    inventors: list[str] = field(default_factory=list)
    citations: list[Citation] = field(default_factory=list)
    family_key: str | None = None
    content_sha256: str | None = None
    parser_version: str = PARSER_VERSION

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _iso(date_text: str | None) -> str | None:
    if not date_text:
        return None
    d = date_text.strip()
    if re.fullmatch(r"\d{8}", d):
        return f"{d[0:4]}-{d[4:6]}-{d[6:8]}"
    return None


def _clean(text: str) -> str:
    text = text.replace("\u00a0", " ")
    lines = [_WS.sub(" ", ln).strip() for ln in text.split("\n")]
    joined = "\n".join(ln for ln in lines)
    return _MULTI_NL.sub("\n", joined).strip()


def element_text(el: ET.Element | None) -> str:
    """Flattens mixed content. <br/> becomes a newline; sub/sup are concatenated inline."""
    if el is None:
        return ""
    parts: list[str] = []

    def walk(node: ET.Element) -> None:
        tag = node.tag if isinstance(node.tag, str) else ""
        if tag in _SKIP_TAGS:
            if node.tail:
                parts.append(node.tail)
            return
        if tag == "br":
            parts.append("\n")
        elif node.text:
            parts.append(node.text)
        for child in node:
            walk(child)
        if tag in {"li", "claim-text"}:
            parts.append("\n")
        if node.tail and node is not el:
            parts.append(node.tail)

    walk(el)
    return _clean("".join(parts))


def normalize_publication_id(raw: str) -> str | None:
    """
    Normalises citation strings to a compact id.

    Handles B561 text ("EP-A1- 2 345 678", "US-A1- 2005 046 887", "WO-A1-2010/012345")
    and dnum attributes ("EP0549802A1", "WO2008149539A1").
    """
    if not raw:
        return None
    s = raw.strip().upper()
    m = re.match(r"^([A-Z]{2})\s*-\s*[A-Z]\d?\s*-\s*(.+)$", s)
    if m:
        cc, num = m.group(1), m.group(2)
        num = re.sub(r"[^0-9]", "", num)
        return f"{cc}{num}" if num else None
    m = re.match(r"^([A-Z]{2})(\d+)([A-Z]\d?)?$", s.replace(" ", ""))
    if m:
        return f"{m.group(1)}{m.group(2)}"
    return None


def _first(root: ET.Element, path: str) -> ET.Element | None:
    return root.find(path)


def _date_at(root: ET.Element, path: str) -> str | None:
    el = root.find(path)
    return _iso(el.text) if el is not None and el.text else None


def _english_title(root: ET.Element) -> str | None:
    b540 = root.find(".//B540")
    if b540 is None:
        return None
    lang = None
    for child in list(b540):
        if child.tag == "B541":
            lang = (child.text or "").strip().lower()
        elif child.tag == "B542" and lang == "en":
            title = element_text(child)
            # Bibliographic titles are upper case; keep the source text, only tidy spaces.
            return title
    return None


def parse_epo_xml(xml_text: str) -> EpoDocument:
    """Parses one EPO publication XML document."""
    # The DOCTYPE references an external DTD that ElementTree does not fetch; strip it.
    body = re.sub(r"<!DOCTYPE[^>]*>", "", xml_text, count=1)
    root = safe_fromstring(body)  # rejects entity expansion / external entity attacks

    country = root.get("country", "EP")
    doc_number = root.get("doc-number", "").strip()
    kind = root.get("kind", "").strip()
    language = (root.get("lang") or "").lower()
    pub_id = f"{country}{doc_number}{kind}"

    abstract_el = root.find("abstract")
    abstract = element_text(abstract_el) if abstract_el is not None else None

    passages: list[Passage] = []
    if abstract:
        passages.append(Passage(section="ABSTRACT", number=None, text=abstract))

    # Claims: prefer the English claim set.
    claims_sets = root.findall("claims")
    en_claims = next((c for c in claims_sets if (c.get("lang") or "").lower() == "en"), None)
    if en_claims is None and claims_sets:
        en_claims = claims_sets[0] if (claims_sets[0].get("lang") or language) == "en" else None
    if en_claims is not None:
        for claim in en_claims.findall("claim"):
            num = (claim.get("num") or "").lstrip("0") or None
            text = element_text(claim)
            if text:
                passages.append(Passage(section="CLAIM", number=num, text=text))

    description = root.find("description")
    if description is not None and (description.get("lang") or language) == "en":
        heading: str | None = None
        for node in list(description):
            if node.tag == "heading":
                heading = element_text(node) or heading
            elif node.tag == "p":
                text = element_text(node)
                if text:
                    passages.append(
                        Passage(section="DESCRIPTION", number=(node.get("num") or None), text=text, heading=heading)
                    )

    codes: list[str] = []
    for c in root.findall(".//B510EP/classification-ipcr/text") + root.findall(".//B510/classification-ipcr/text"):
        m = re.match(r"\s*([A-H]\d\d[A-Z])\s*(\d+)\s*/\s*(\d+)", c.text or "")
        if m:
            code = f"{m.group(1)}{m.group(2)}/{m.group(3)}"
            if code not in codes:
                codes.append(code)

    priority_claims: list[str] = []
    priority_dates: list[str] = []
    b300 = root.find(".//B300")
    if b300 is not None:
        current_num: str | None = None
        current_date: str | None = None
        for child in list(b300):
            if child.tag == "B310":
                current_num = (child.text or "").strip()
            elif child.tag == "B320":
                current_date = _iso(child.findtext("date"))
            elif child.tag == "B330":
                ctry = (child.findtext("ctry") or "").strip()
                if current_num:
                    priority_claims.append(f"{ctry}:{current_num.replace(' ', '')}")
                if current_date:
                    priority_dates.append(current_date)
                current_num, current_date = None, None

    filing_date = _date_at(root, ".//B220/date")
    application_number = (root.findtext(".//B210") or "").strip() or None
    priority_date = min(priority_dates) if priority_dates else filing_date

    applicants = [element_text(s) for s in root.findall(".//B711/snm")] + [
        element_text(s) for s in root.findall(".//B731/snm")
    ]
    inventors = [element_text(s) for s in root.findall(".//B721/snm")]

    citations: list[Citation] = []
    seen: set[str] = set()
    for b561 in root.findall(".//B560/B561"):
        raw = (b561.findtext("text") or "").strip()
        if not raw:
            pc = b561.find("patcit")
            raw = (pc.get("dnum") if pc is not None else "") or ""
        cid = normalize_publication_id(raw)
        if cid and cid not in seen:
            seen.add(cid)
            citations.append(Citation(id=cid, raw=raw, source="examiner"))
    for cit in root.findall(".//srep-citations/citation"):
        pc = cit.find("patcit")
        if pc is None:
            continue
        cid = normalize_publication_id(pc.get("dnum") or "")
        passage_txt = " ".join(element_text(p) for p in cit.findall("rel-passage/passage")) or None
        if cid and cid not in seen:
            seen.add(cid)
            citations.append(
                Citation(
                    id=cid,
                    raw=pc.get("dnum") or "",
                    category=(cit.findtext("category") or "").strip() or None,
                    source="examiner",
                    passages=passage_txt,
                )
            )
    for pc in root.findall(".//ep-reference-list//patcit"):
        cid = normalize_publication_id(pc.get("dnum") or "")
        if cid and cid not in seen:
            seen.add(cid)
            citations.append(Citation(id=cid, raw=pc.get("dnum") or "", source="applicant"))

    family_key = (
        "PRIO:" + "|".join(sorted(priority_claims))
        if priority_claims
        else (f"APP:{application_number}" if application_number else f"DOC:{country}{doc_number}")
    )

    return EpoDocument(
        id=f"{country}{doc_number}",  # one record per EP number; citations resolve to this id
        publication_number=pub_id,
        country=country,
        doc_number=doc_number,
        kind=kind,
        language=language,
        title=_english_title(root),
        abstract=abstract,
        passages=passages,
        classification_codes=codes,
        publication_date=_iso(root.get("date-publ")),
        first_publication_date=_date_at(root, ".//B430/date") or _date_at(root, ".//B140/date"),
        filing_date=filing_date,
        priority_date=priority_date,
        priority_claims=priority_claims,
        application_number=application_number,
        applicants=[a for a in applicants if a],
        inventors=[i for i in inventors if i],
        citations=citations,
        family_key=family_key,
        content_sha256=hashlib.sha256(xml_text.encode("utf-8")).hexdigest(),
    )
