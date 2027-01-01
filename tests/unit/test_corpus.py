import copy
import json
from pathlib import Path

import pytest
from sqlalchemy import select

from backend.app.corpus.epo_xml import normalize_publication_id, parse_epo_xml
from backend.app.corpus.store import upsert_records, validate_record
from backend.app.db.models import PatentDocument
from backend.app.db.session import Base, SessionLocal, configure_database, dispose_database, get_engine

FIX = Path(__file__).resolve().parents[1] / "fixtures" / "epo"
REPO = Path(__file__).resolve().parents[2]


@pytest.fixture
def db(tmp_path):
    configure_database(f"sqlite:///{tmp_path}/c.db")
    Base.metadata.create_all(get_engine())
    with SessionLocal() as s:
        yield s
    dispose_database()


def test_parse_granted_patent_with_examiner_citations():
    d = parse_epo_xml((FIX / "EP2899780NWB1.xml").read_text())
    assert d.id == "EP2899780" and d.publication_number == "EP2899780B1" and d.kind == "B1"
    assert d.language == "en"
    assert d.publication_date == "2017-01-11"
    assert d.priority_date == "2014-01-28"
    assert d.first_publication_date and d.first_publication_date < d.publication_date
    assert d.classification_codes[0].startswith("H01M")
    claims = [p for p in d.passages if p.section == "CLAIM"]
    assert claims and claims[0].number == "1"
    desc = [p for p in d.passages if p.section == "DESCRIPTION"]
    assert desc and all(p.number for p in desc)
    assert len({p.number for p in desc}) == len(desc)
    assert {c.id for c in d.citations if c.source == "examiner"} >= {"EP2043180", "EP2388847"}
    assert d.family_key and d.family_key.startswith("PRIO:")


def test_parse_application_with_search_report_categories():
    d = parse_epo_xml((FIX / "EP3401993NWA1.xml").read_text())
    assert d.id == "EP3401993" and d.kind == "A1"
    assert any(p.section == "ABSTRACT" for p in d.passages)
    cats = {c.id: c.category for c in d.citations if c.source == "examiner"}
    assert cats.get("US2005212495") == "X"


@pytest.mark.parametrize(
    "raw,expected",
    [("EP-A1- 2 345 678", "EP2345678"), ("US-A1- 2005 046 887", "US2005046887"), ("WO-A1-2006/043760", "WO2006043760")],
)
def test_citation_numbers_are_normalised(raw, expected):
    assert normalize_publication_id(raw) == expected


def _record(**kw):
    rec = {
        "id": "EP1234567",
        "publication_number": "EP1234567A1",
        "country": "EP",
        "kind": "A1",
        "title": "BATTERY SEPARATOR",
        "publication_date": "2020-01-01",
        "priority_date": "2019-01-01",
        "source_url": "https://data.epo.org/x",
        "source_name": "EPO",
        "passages": [
            {"section": "CLAIM", "number": "1", "text": "A separator comprising a porous film."},
            {"section": "DESCRIPTION", "number": "0001", "text": "Background."},
        ],
    }
    rec.update(kw)
    return rec


def test_validation_quarantines_bad_records():
    assert validate_record(_record(), "AUTHENTIC") == []
    assert "no claims" in validate_record(
        _record(passages=[{"section": "DESCRIPTION", "number": "1", "text": "x"}]), "AUTHENTIC"
    )
    assert "priority date after publication date" in validate_record(_record(priority_date="2021-01-01"), "AUTHENTIC")
    assert any("provenance" in i for i in validate_record(_record(source_url=None), "AUTHENTIC"))
    assert any("real publication-number" in i for i in validate_record(_record(), "SYNTHETIC"))
    dup = _record(
        passages=[
            {"section": "CLAIM", "number": "1", "text": "a"},
            {"section": "DESCRIPTION", "number": "1", "text": "b"},
            {"section": "DESCRIPTION", "number": "1", "text": "c"},
        ]
    )
    assert "duplicate description paragraph numbers" in validate_record(dup, "AUTHENTIC")


def test_upsert_is_idempotent_and_versions_changes(db):
    s1 = upsert_records(db, [_record()], "AUTHENTIC")
    db.commit()
    assert s1.inserted == 1
    s2 = upsert_records(db, [_record()], "AUTHENTIC")
    db.commit()
    assert s2.unchanged == 1 and s2.inserted == 0
    changed = _record()
    changed["passages"] = copy.deepcopy(changed["passages"]) + [
        {"section": "CLAIM", "number": "2", "text": "Claim two."}
    ]
    s3 = upsert_records(db, [changed], "AUTHENTIC")
    db.commit()
    doc = db.get(PatentDocument, "EP1234567")
    assert s3.updated == 1 and doc.version == 2 and len(doc.passages) == 3
    assert doc.title == "Battery separator"  # all-caps EPO titles are sentence-cased for display


def test_invalid_record_is_quarantined_not_served(db):
    upsert_records(db, [_record(id="EP7654321", passages=[])], "AUTHENTIC")
    db.commit()
    doc = db.get(PatentDocument, "EP7654321")
    assert doc.verification_status == "QUARANTINED" and doc.validation_issues


def test_synthetic_fixtures_never_use_real_publication_numbers():
    data = json.loads((REPO / "data/fixtures/synthetic_patents.json").read_text())
    for rec in data["records"]:
        assert rec["id"].startswith("SYNTH-")
        assert rec["country"] == "ZZ" and rec.get("source_url") is None
        assert validate_record(rec, "SYNTHETIC") == []


def test_committed_corpus_records_validate(db):
    path = REPO / "data/corpus/epo_h01m.jsonl.gz"
    if not path.exists():
        pytest.fail("authentic corpus snapshot missing: run scripts/ingestion/build_epo_corpus.py")
    from backend.app.corpus.store import iter_jsonl_gz

    recs = list(iter_jsonl_gz(path))
    assert len(recs) > 500
    bad = {r["id"]: validate_record(r, "AUTHENTIC") for r in recs}
    assert {k: v for k, v in bad.items() if v} == {}
    assert all(r["source_url"].startswith("https://data.epo.org/") for r in recs)
    assert len({r["id"] for r in recs}) == len(recs)
    # spot-check against the raw publication: quote text must be verbatim from the source XML
    rec = next(r for r in recs if r["id"] == "EP2899780")
    parsed = parse_epo_xml((FIX / "EP2899780NWB1.xml").read_text())
    assert [p["text"] for p in rec["passages"]] == [p.text for p in parsed.passages]
    assert db.execute(select(PatentDocument)).first() is None
