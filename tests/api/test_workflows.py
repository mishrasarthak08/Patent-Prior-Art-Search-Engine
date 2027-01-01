"""End-to-end product workflows through the HTTP API."""

import csv
import io
import json

from sqlalchemy import func, select

from backend.app.db.models import AuditLog, EvidenceMapping, SearchExecution
from backend.app.db.session import SessionLocal
from tests.conftest import CLAIM


def test_search_review_annotate_export(api_factory):
    researcher, reviewer = api_factory("researcher"), api_factory("reviewer")
    res = researcher.post("/api/v1/search", json={"claim": CLAIM, "top_k": 5}).json()
    assert res["persisted"] and res["execution_mode"] == "LEXICAL_ONLY"
    assert res["stages"]["dense"]["status"] == "SKIPPED" and res["stages"]["rerank"]["status"] == "SKIPPED"
    assert "not probabilities" in res["notice"]
    assert all(r["verification_status"] == "SYNTHETIC" for r in res["results"])
    for r in res["results"]:
        assert "probability" not in json.dumps(r["scores"])
        for e in r["evidence"]:
            assert e["passage_label"] != "[0001]" or e["passage_number"] == "0001"
            if e["quote"]:
                assert e["quote_verified"] and e["char_end"] > e["char_start"]
    sid = res["search_id"]
    detail = reviewer.get(f"/api/v1/searches/{sid}").json()
    cell = detail["evidence"][0]
    r1 = reviewer.post(
        f"/api/v1/evidence/{cell['id']}/review", json={"decision": "PARTIAL", "notes": "only the cathode"}
    ).json()
    r2 = reviewer.post(f"/api/v1/evidence/{cell['id']}/review", json={"decision": "NEEDS_FOLLOW_UP"}).json()
    assert r1["review_decision"] == "PARTIAL"  # PARTIAL is kept distinct from REJECTED
    assert [h["decision"] for h in r2["history"]] == ["PARTIAL", "NEEDS_FOLLOW_UP"]
    assert r2["history"][1]["previous_decision"] == "PARTIAL"
    doc = res["results"][0]["doc_id"]
    assert (
        reviewer.post(f"/api/v1/searches/{sid}/annotate", json={"doc_id": doc, "relevance": "RELEVANT"}).status_code
        == 200
    )
    assert (
        reviewer.post(
            f"/api/v1/searches/{sid}/annotate", json={"doc_id": "SYNTH-9999", "relevance": "RELEVANT"}
        ).status_code
        == 422
    )
    # dossier-selected export keeps only chosen, reviewer-relevant docs and carries review decisions
    exp = reviewer.get(f"/api/v1/searches/{sid}/export?format=json&only_relevant=true")
    data = json.loads(exp.text)
    assert [d["doc_id"] for d in data["documents"]] == [doc]
    assert exp.headers["cache-control"] == "no-store"
    rows = list(csv.reader(io.StringIO(reviewer.get(f"/api/v1/searches/{sid}/export?format=csv&doc_ids={doc}").text)))
    assert {r[0] for r in rows[2:]} == {"1"}
    assert reviewer.get(f"/api/v1/searches/{sid}/export?format=csv&doc_ids=SYNTH-9999").status_code == 422
    html = reviewer.get(f"/api/v1/searches/{sid}/export?format=html").text
    assert "NEEDS_FOLLOW_UP" in html and "only the cathode" not in html  # latest decision replaced the note


def test_ledger_filters(api_factory):
    researcher = api_factory("researcher")
    sid = researcher.post("/api/v1/search", json={"claim": CLAIM, "top_k": 3}).json()["search_id"]
    all_cells = researcher.get(f"/api/v1/evidence?search_id={sid}").json()
    strong = researcher.get(f"/api/v1/evidence?search_id={sid}&support_level=STRONG_MATCH").json()
    assert all(c["support_level"] == "STRONG_MATCH" for c in strong) and len(strong) <= len(all_cells)
    assert researcher.get("/api/v1/evidence?support_level=DIRECTLY_SUPPORTED").status_code == 422


def test_iterative_search_reports_gap_resolution_rule(api_factory):
    researcher = api_factory("researcher")
    res = researcher.post("/api/v1/search/iterative", json={"claim": CLAIM, "top_k": 3}).json()
    assert res["search_type"] == "ITERATIVE"
    gs = res["iterative"]["gap_summary"]
    assert "re-analysed evidence" in gs["resolution_rule"]
    assert gs["limitations"] == len(res["decomposition"]["elements"])
    assert all(r["evidence_status"] == "ANALYZED" for r in res["results"])


def test_claim_map_rejects_unknown_ids_and_charts_selected_docs(api_factory):
    researcher = api_factory("researcher")
    r = researcher.post("/api/v1/claim-map", json={"claims": [CLAIM], "doc_ids": ["SYNTH-0001", "US11121404B2"]})
    assert r.status_code == 422 and "US11121404B2" in r.text
    r = researcher.post(
        "/api/v1/claim-map",
        json={
            "claims": [CLAIM, "A separator comprising a ceramic coating layer."],
            "doc_ids": ["SYNTH-0001", "SYNTH-0002"],
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert len(body["claims"]) == 2
    assert [d["doc_id"] for d in body["claims"][0]["documents"]] == ["SYNTH-0001", "SYNTH-0002"]
    assert all(
        len(d["evidence"]) == len(body["claims"][0]["decomposition"]["elements"])
        for d in body["claims"][0]["documents"]
    )


def test_ephemeral_search_persists_nothing_but_an_audit_hash(api_factory, caplog):
    researcher = api_factory("researcher")
    caplog.set_level("DEBUG")
    with SessionLocal() as db:
        before = db.execute(select(func.count()).select_from(SearchExecution)).scalar_one()
    res = researcher.post("/api/v1/search", json={"claim": CLAIM, "ephemeral": True}).json()
    assert res["search_id"] is None and res["persisted"] is False
    with SessionLocal() as db:
        assert db.execute(select(func.count()).select_from(SearchExecution)).scalar_one() == before
        assert db.execute(select(func.count()).select_from(EvidenceMapping)).scalar_one() == 0
        log = db.execute(select(AuditLog).where(AuditLog.action == "search.standard")).scalars().all()[-1]
        assert log.details["claim_sha256"] and log.details["persisted"] is False
        assert "lithium" not in json.dumps(log.details)
    assert "fluoroethylene" not in caplog.text


def test_documents_explore_compare_graph_coverage_saved(api_factory):
    api = api_factory("researcher")
    doc = api.get("/api/v1/documents/SYNTH-0001").json()
    assert doc["verification_status"] == "SYNTHETIC" and doc["passages"]
    assert api.get("/api/v1/documents/US11121404B2").status_code == 404
    ex = api.get("/api/v1/patents/explore?q=silicon anode&page_size=5").json()
    assert ex["total"] > 0 and len(ex["items"]) <= 5
    cmp_ = api.post("/api/v1/patents/compare", json={"doc_ids": ["SYNTH-0001", "SYNTH-0002"]}).json()
    assert "SYNTH-0001|SYNTH-0002" in cmp_["pairwise_term_overlap"]
    assert api.post("/api/v1/patents/compare", json={"doc_ids": ["SYNTH-0001", "NOPE"]}).status_code == 422
    assert api.get("/api/v1/patents/SYNTH-0001/graph").json()["nodes"][0]["role"] == "focus"
    cov = api.get("/api/v1/corpus/coverage").json()
    assert cov["synthetic_documents"] == 58
    saved = api.post("/api/v1/saved-documents", json={"doc_id": "SYNTH-0001", "tags": ["cathode"]})
    assert saved.status_code == 201
    assert api.post("/api/v1/saved-documents", json={"doc_id": "SYNTH-0001"}).status_code == 409
    assert [s["doc_id"] for s in api.get("/api/v1/saved-documents").json()] == ["SYNTH-0001"]
    assert api.delete(f"/api/v1/saved-documents/{saved.json()['id']}").status_code == 204


def test_matter_lifecycle(api_factory):
    api = api_factory("researcher")
    m = api.post("/api/v1/matters", json={"name": "New matter", "matter_number": "X-1"}).json()
    assert m["my_matter_role"] == "LEAD"
    assert api.patch(f"/api/v1/matters/{m['id']}", json={"status": "CLOSED"}).json()["status"] == "CLOSED"
    assert api.post("/api/v1/search", json={"claim": CLAIM, "project_id": m["id"]}).status_code == 409
    assert api.delete(f"/api/v1/matters/{m['id']}").status_code == 403  # admin only
