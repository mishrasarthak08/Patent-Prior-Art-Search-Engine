"""
Search / claim-chart exports (JSON, CSV, Markdown, HTML).

* Only documents selected by the caller are exported (dossier selection), in ranking order.
* Each evidence cell carries its automated match level *and* the human review decision, notes,
  reviewer and time. Unreviewed cells are labelled as such; rejected cells can be excluded.
* Every text field is escaped for the target format. CSV cells that a spreadsheet would treat
  as a formula (=, +, -, @, tab, CR) are prefixed with an apostrophe.
"""

from __future__ import annotations

import csv
import datetime as dt
import html
import io
import json
from dataclasses import dataclass
from typing import Any, Literal

ExportFormat = Literal["json", "csv", "md", "html"]

DISCLAIMER = (
    "Automated prior-art triage. Match levels are lexical/semantic signals for professional review; "
    "scores are uncalibrated and are not probabilities. Nothing in this export is a legal opinion on "
    "novelty, obviousness or infringement. Verify every quote against the cited source."
)


@dataclass
class ExportCell:
    element_id: str
    limitation_text: str
    support_level: str
    quote: str | None
    quote_verified: bool
    passage_label: str | None
    char_start: int | None
    char_end: int | None
    rationale: str
    review_decision: str
    review_notes: str | None
    reviewed_by: str | None
    reviewed_at: str | None


@dataclass
class ExportDoc:
    rank: int
    doc_id: str
    publication_number: str
    title: str
    applicants: list[str]
    publication_date: str | None
    priority_date: str | None
    source_url: str | None
    verification_status: str
    relevance: str
    annotation_notes: str | None
    cells: list[ExportCell]


@dataclass
class ExportBundle:
    search_id: str
    created_at: str
    exported_at: str
    exported_by: str
    search_type: str
    execution_mode: str
    claim: str
    elements: list[dict[str, Any]]
    filters: dict[str, Any]
    corpus_fingerprint: str | None
    documents: list[ExportDoc]


_FORMULA_START = ("=", "+", "-", "@", "\t", "\r")


def csv_safe(value: Any) -> str:
    s = "" if value is None else str(value)
    return "'" + s if s.startswith(_FORMULA_START) else s


def to_json(b: ExportBundle) -> str:
    def enc(o: Any) -> Any:
        if hasattr(o, "__dataclass_fields__"):
            return {k: enc(getattr(o, k)) for k in o.__dataclass_fields__}
        if isinstance(o, list):
            return [enc(x) for x in o]
        return o

    return json.dumps({"disclaimer": DISCLAIMER, **enc(b)}, indent=2, ensure_ascii=False)


def to_csv(b: ExportBundle) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, quoting=csv.QUOTE_ALL)
    w.writerow(["# " + DISCLAIMER])
    w.writerow(
        [
            "rank",
            "publication_number",
            "title",
            "publication_date",
            "relevance",
            "element_id",
            "limitation",
            "automated_match",
            "quote",
            "quote_verified",
            "location",
            "char_start",
            "char_end",
            "review_decision",
            "review_notes",
            "reviewed_by",
            "reviewed_at",
            "source_url",
        ]
    )
    for d in b.documents:
        for c in d.cells:
            w.writerow(
                [
                    csv_safe(x)
                    for x in (
                        d.rank,
                        d.publication_number,
                        d.title,
                        d.publication_date,
                        d.relevance,
                        c.element_id,
                        c.limitation_text,
                        c.support_level,
                        c.quote,
                        c.quote_verified,
                        c.passage_label,
                        c.char_start,
                        c.char_end,
                        c.review_decision,
                        c.review_notes,
                        c.reviewed_by,
                        c.reviewed_at,
                        d.source_url,
                    )
                ]
            )
    return buf.getvalue()


def _md(s: Any) -> str:
    text = "" if s is None else str(s)
    for ch in ("\\", "`", "*", "_", "[", "]", "<", ">", "|", "#"):
        text = text.replace(ch, "\\" + ch)
    return text.replace("\n", " ")


def to_markdown(b: ExportBundle) -> str:
    out = [
        f"# Prior-art claim chart — search {_md(b.search_id)}",
        "",
        f"> {_md(DISCLAIMER)}",
        "",
        f"- Search date: {_md(b.created_at)}  ",
        f"- Exported: {_md(b.exported_at)} by {_md(b.exported_by)}  ",
        f"- Mode: {_md(b.search_type)} / {_md(b.execution_mode)}  ",
        f"- Corpus fingerprint: `{(b.corpus_fingerprint or '')[:16]}`",
        "",
        "## Claim",
        "",
        _md(b.claim),
        "",
        "## Limitations",
        "",
    ]
    out += [f"- **{_md(e['element_id'])}** {_md(e['text'])}" for e in b.elements]
    for d in b.documents:
        out += [
            "",
            f"## {d.rank}. {_md(d.publication_number)} — {_md(d.title)}",
            "",
            f"Applicants: {_md(', '.join(d.applicants))} · Published {_md(d.publication_date)} · "
            f"Relevance (reviewer): {_md(d.relevance)} · Source: {_md(d.source_url or 'n/a')}",
        ]
        if d.annotation_notes:
            out.append(f"\nNotes: {_md(d.annotation_notes)}")
        out += ["", "| Limitation | Automated match | Evidence | Location | Review |", "|---|---|---|---|---|"]
        for c in d.cells:
            quote = f"“{_md(c.quote)}”" + ("" if c.quote_verified else " (unverified)") if c.quote else "—"
            review = _md(c.review_decision) + (f": {_md(c.review_notes)}" if c.review_notes else "")
            out.append(
                f"| **{_md(c.element_id)}** {_md(c.limitation_text)} | {_md(c.support_level)} | {quote} | "
                f"{_md(c.passage_label or '—')} | {review} |"
            )
    return "\n".join(out) + "\n"


def to_html(b: ExportBundle) -> str:
    e = html.escape
    rows = []
    for d in b.documents:
        cells = "".join(
            "<tr>"
            f"<td>{e(c.element_id)}</td><td>{e(c.limitation_text)}</td><td>{e(c.support_level)}</td>"
            f"<td>{('<q>' + e(c.quote) + '</q>' + ('' if c.quote_verified else ' <em>(unverified)</em>')) if c.quote else '—'}</td>"
            f"<td>{e(c.passage_label or '—')}</td>"
            f"<td>{e(c.review_decision)}{(' — ' + e(c.review_notes)) if c.review_notes else ''}</td>"
            "</tr>"
            for c in d.cells
        )
        link = (
            f'<a href="{e(d.source_url, quote=True)}" rel="noopener noreferrer">source</a>'
            if d.source_url and d.source_url.startswith("https://")
            else ""
        )
        rows.append(
            f"<section><h2>{d.rank}. {e(d.publication_number)} — {e(d.title)}</h2>"
            f"<p class=meta>{e(', '.join(d.applicants))} · published {e(d.publication_date or '—')} · "
            f"reviewer relevance: {e(d.relevance)} {link}</p>"
            + (f"<p>{e(d.annotation_notes)}</p>" if d.annotation_notes else "")
            + "<table><thead><tr><th>#</th><th>Limitation</th><th>Automated match</th><th>Evidence</th>"
            "<th>Location</th><th>Review</th></tr></thead><tbody>" + cells + "</tbody></table></section>"
        )
    elements = "".join(f"<li><b>{e(x['element_id'])}</b> {e(x['text'])}</li>" for x in b.elements)
    return (
        "<!DOCTYPE html><html lang=en><head><meta charset=utf-8>"
        "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'\">"
        f"<title>Claim chart {e(b.search_id)}</title><style>"
        "body{font-family:Georgia,serif;background:#fbf8f1;color:#1d1a15;max-width:1100px;margin:2rem auto;padding:0 1rem}"
        "table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #d9cfbb;padding:6px;vertical-align:top;text-align:left}"
        ".meta{color:#6b6253;font-size:13px}.disc{border-left:3px solid #b5603a;padding:8px 12px;background:#f4eee2;font-size:13px}"
        "</style></head><body>"
        f"<h1>Prior-art claim chart</h1><p class=disc>{e(DISCLAIMER)}</p>"
        f"<p class=meta>Search {e(b.search_id)} · {e(b.created_at)} · exported {e(b.exported_at)} by {e(b.exported_by)} · "
        f"{e(b.search_type)} / {e(b.execution_mode)}</p>"
        f"<h2>Claim</h2><p>{e(b.claim)}</p><h2>Limitations</h2><ol>{elements}</ol>" + "".join(rows) + "</body></html>"
    )


RENDERERS = {
    "json": (to_json, "application/json"),
    "csv": (to_csv, "text/csv"),
    "md": (to_markdown, "text/markdown"),
    "html": (to_html, "text/html"),
}


def render(b: ExportBundle, fmt: ExportFormat) -> tuple[str, str]:
    fn, mime = RENDERERS[fmt]
    return fn(b), mime


def iso(v: dt.datetime | None) -> str | None:
    return v.isoformat() if v else None
