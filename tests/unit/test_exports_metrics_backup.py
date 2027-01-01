import csv
import io
import json
import math
import sqlite3

import pytest

from backend.app.db.backup_restore import backup_sqlite, restore_sqlite
from backend.app.evaluation.metrics import bootstrap_ci, ndcg_at_k, precision_at_k, recall_at_k, reciprocal_rank
from backend.app.services import exports


def bundle(quote='=HYPERLINK("http://evil")', title="<script>alert(1)</script>"):
    cell = exports.ExportCell(
        element_id="E1",
        limitation_text="a | b *bold*",
        support_level="PARTIAL_MATCH",
        quote=quote,
        quote_verified=True,
        passage_label="[0012]",
        char_start=0,
        char_end=5,
        rationale="r",
        review_decision="PARTIAL",
        review_notes="@SUM(A1)",
        reviewed_by="r@example.com",
        reviewed_at="2026-01-01T00:00:00",
    )
    doc = exports.ExportDoc(
        rank=1,
        doc_id="EP1",
        publication_number="EP1A1",
        title=title,
        applicants=["Acme"],
        publication_date="2020-01-01",
        priority_date=None,
        source_url="javascript:alert(1)",
        verification_status="AUTHENTIC",
        relevance="RELEVANT",
        annotation_notes=None,
        cells=[cell],
    )
    return exports.ExportBundle(
        search_id="s1",
        created_at="t",
        exported_at="t",
        exported_by="u@example.com",
        search_type="STANDARD",
        execution_mode="LEXICAL_ONLY",
        claim="-1+1 claim",
        elements=[{"element_id": "E1", "text": "a"}],
        filters={},
        corpus_fingerprint="abc",
        documents=[doc],
    )


def test_csv_neutralises_formulas():
    rows = list(csv.reader(io.StringIO(exports.to_csv(bundle()))))
    data = rows[2]
    assert all(not v.startswith(("=", "+", "-", "@")) for v in data)
    assert "'=HYPERLINK" in ",".join(data) and "'@SUM(A1)" in data


def test_html_escapes_and_drops_non_https_links():
    out = exports.to_html(bundle())
    assert "<script>alert(1)</script>" not in out and "&lt;script&gt;" in out
    assert "javascript:" not in out
    assert "Content-Security-Policy" in out


def test_markdown_escapes_table_syntax():
    out = exports.to_markdown(bundle(title="a | b"))
    assert "a \\| b" in out and "\\*bold\\*" in out


def test_json_contains_review_decisions_and_disclaimer():
    data = json.loads(exports.to_json(bundle()))
    assert data["disclaimer"].startswith("Automated prior-art triage")
    assert data["documents"][0]["cells"][0]["review_decision"] == "PARTIAL"


def test_metrics_definitions():
    ranked = ["a", "b", "c"]
    assert precision_at_k(ranked, {"b"}, 5) == pytest.approx(1 / 5)  # divides by k
    assert recall_at_k(ranked, {"b", "z"}, 3) == 0.5
    assert reciprocal_rank(ranked, {"c"}) == pytest.approx(1 / 3)
    assert reciprocal_rank(ranked, {"z"}) == 0.0
    assert ndcg_at_k(["x", "b"], {"b"}, 10) == pytest.approx(1 / math.log2(3))
    assert ndcg_at_k(["b", "c"], {"b", "c"}, 10) == pytest.approx(1.0)
    lo, hi = bootstrap_ci([0.0, 1.0] * 20)
    assert lo < 0.5 < hi


def test_sqlite_backup_restore_roundtrip_and_tamper_detection(tmp_path):
    db = tmp_path / "app.db"
    with sqlite3.connect(db) as c:
        c.execute("create table t(x)")
        c.execute("insert into t values (1)")
    info = backup_sqlite(f"sqlite:///{db}", tmp_path / "bk")
    with sqlite3.connect(db) as c:
        c.execute("delete from t")
    restore_sqlite(info["path"], f"sqlite:///{db}")
    with sqlite3.connect(db) as c:
        assert c.execute("select count(*) from t").fetchone()[0] == 1
    with open(info["path"], "ab") as f:
        f.write(b"tamper")
    with pytest.raises(RuntimeError, match="checksum"):
        restore_sqlite(info["path"], f"sqlite:///{db}")
