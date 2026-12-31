"""
Regression test suite covering P0/P1/P2 bugs discovered during Principal Software Engineer audit:
- Fresh database cold-start schema bootstrap
- Account closure workspace isolation & suspended/deleted JWT revocation
- Personal workspace privacy & case-insensitive role normalization
- Ethical Wall enforcement across PATCH/DELETE/search/saved-documents & cross-tenant member guard
- Read-only VIEWER RBAC mutation restrictions
- Per-request X-Confidential-Mode zero-egress enforcement
- Evidence ledger coordinates, short-quote matching, SHA-256 hashing, PARTIALLY_SUPPORTING mapping & org audit logs
- Dossier HTML export XSS escaping & CSV/Markdown safety
- Saved document deduplication, multi-claim-map / compare edge cases, bounded pagination
"""

import os
import subprocess
import sys
import uuid
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.db.models import PatentDocument, User
from backend.app.db.session import SessionLocal
from backend.app.evidence.ledger import locate_text_coordinates
from backend.app.main import app, limiter
from backend.app.retrieval.evidence_analyzer import EvidenceAnalyzer
from backend.app.schemas import ClaimElement

client = TestClient(app)


def _register_user(email: str, full_name: str, password: str = "SecurePass123!", org_name: str | None = None):
    payload: dict = {"email": email, "full_name": full_name, "password": password}
    if org_name:
        payload["organization_name"] = org_name
    res = client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 200, res.text
    return res.json()


def test_fresh_sqlite_cold_start_bootstrap(tmp_path):
    """B0: Importing backend.app.main against a brand-new empty SQLite DB must initialize tables cleanly."""
    fresh_db = tmp_path / "cold_start.db"
    env = os.environ.copy()
    env["DATABASE_URL"] = f"sqlite:///{fresh_db}"
    env["GOOGLE_API_KEY"] = "dummy_test_key"
    env["COHERE_API_KEY"] = "dummy_cohere_key"

    proc = subprocess.run(
        [sys.executable, "-c", "from backend.app.main import app; print('OK')"],
        env=env,
        capture_output=True,
        text=True,
        timeout=30,
    )
    assert proc.returncode == 0, f"Cold start failed: {proc.stderr}"
    assert "OK" in proc.stdout


def test_account_deletion_preserves_org_workspace_and_blocks_deleted_jwt():
    """B1 & B3: Deleting a user while an ORGANIZATION workspace is active must not wipe shared org data."""
    suffix = uuid.uuid4().hex[:6]
    alice = _register_user(f"alice_{suffix}@firm.test", "Alice Owner", org_name=f"Firm {suffix}")
    tok_a = alice["access_token"]
    ws_a = client.get("/api/v1/workspaces", headers={"Authorization": f"Bearer {tok_a}"}).json()
    org_ws = next(w for w in ws_a if w["workspace_type"] == "ORGANIZATION")

    bob_email = f"bob_{suffix}@firm.test"
    inv = client.post(
        "/api/v1/organization/invite",
        json={"email": bob_email, "role": "attorney"},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert inv.status_code == 200
    bob = client.post("/api/v1/auth/login", json={"email": bob_email, "password": "patent2026"}).json()
    tok_b = bob["access_token"]

    # Alice registers a shared matter in the organization workspace
    m_res = client.post(
        "/api/v1/matters",
        json={"name": f"Shared Patent Docket {suffix}"},
        headers={"Authorization": f"Bearer {tok_a}", "X-Workspace-Id": org_ws["id"]},
    )
    assert m_res.status_code == 200

    # Bob deletes his account while switched to the shared ORGANIZATION workspace
    del_res = client.delete(
        "/api/v1/user/account",
        headers={"Authorization": f"Bearer {tok_b}", "X-Workspace-Id": org_ws["id"]},
    )
    assert del_res.status_code == 200

    # Shared org matter created by Alice MUST still exist
    matters_after = client.get(
        "/api/v1/matters",
        headers={"Authorization": f"Bearer {tok_a}", "X-Workspace-Id": org_ws["id"]},
    )
    assert matters_after.status_code == 200
    assert any(m["name"] == f"Shared Patent Docket {suffix}" for m in matters_after.json())

    # Bob's pre-existing JWT and login are permanently rejected
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": bob_email, "password": "patent2026"}).status_code == 401


def test_personal_workspace_isolation_and_role_normalization():
    """B2 & B6: Colleagues in the same org must not see each other's PERSONAL workspaces; lowercase roles work cleanly."""
    suffix = uuid.uuid4().hex[:6]
    alice = _register_user(f"alice_p_{suffix}@firm.test", "Alice Partner", org_name=f"OrgP {suffix}")
    tok_a = alice["access_token"]

    # Invite colleague with lowercase 'admin' and reject invalid roles
    bad_role = client.post(
        "/api/v1/organization/invite",
        json={"email": f"bad_{suffix}@firm.test", "role": "SUPERUSER"},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert bad_role.status_code == 400

    carol_email = f"carol_p_{suffix}@firm.test"
    good_inv = client.post(
        "/api/v1/organization/invite",
        json={"email": carol_email, "role": "admin"},
        headers={"Authorization": f"Bearer {tok_a}"},
    )
    assert good_inv.status_code == 200

    tok_c = client.post("/api/v1/auth/login", json={"email": carol_email, "password": "patent2026"}).json()[
        "access_token"
    ]
    ws_c = client.get("/api/v1/workspaces", headers={"Authorization": f"Bearer {tok_c}"}).json()
    personal_for_c = [w for w in ws_c if w["workspace_type"] == "PERSONAL"]
    assert len(personal_for_c) == 1
    assert personal_for_c[0]["owner_user_id"] != alice["user"]["id"]

    # Alice also cannot see Carol's PERSONAL workspace
    ws_a = client.get("/api/v1/workspaces", headers={"Authorization": f"Bearer {tok_a}"}).json()
    assert not any(
        w["workspace_type"] == "PERSONAL" and w["owner_user_id"] == personal_for_c[0]["owner_user_id"] for w in ws_a
    )


def test_suspended_user_rejected_on_login_and_jwt():
    """B3: Suspending an active user invalidates both new logins and existing Bearer JWTs."""
    suffix = uuid.uuid4().hex[:6]
    email = f"susp_{suffix}@firm.test"
    reg = _register_user(email, "Suspended Attorney")
    tok = reg["access_token"]

    with SessionLocal() as db:
        u = db.query(User).filter(User.email == email).first()
        assert u is not None
        u.is_active = False
        u.status = "SUSPENDED"
        db.commit()

    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"}).status_code == 401


def test_ethical_wall_cross_tenant_member_and_viewer_rbac():
    """B4 & B5: Enforce Ethical Wall across PATCH/search/save, reject cross-tenant member adds, block VIEWER mutations."""
    suffix = uuid.uuid4().hex[:6]
    alice = _register_user(f"ew_a_{suffix}@alpha.test", "Alice Alpha", org_name=f"Alpha {suffix}")
    tok_a = alice["access_token"]
    org_ws = next(
        w
        for w in client.get("/api/v1/workspaces", headers={"Authorization": f"Bearer {tok_a}"}).json()
        if w["workspace_type"] == "ORGANIZATION"
    )
    h_a = {"Authorization": f"Bearer {tok_a}", "X-Workspace-Id": org_ws["id"]}

    # Invite colleague (ATTORNEY) and read-only VIEWER
    att_email = f"ew_att_{suffix}@alpha.test"
    view_email = f"ew_view_{suffix}@alpha.test"
    assert client.post("/api/v1/organization/invite", json={"email": att_email, "role": "ATTORNEY"}, headers=h_a).status_code == 200
    assert client.post("/api/v1/organization/invite", json={"email": view_email, "role": "VIEWER"}, headers=h_a).status_code == 200
    tok_att = client.post("/api/v1/auth/login", json={"email": att_email, "password": "patent2026"}).json()["access_token"]
    tok_view = client.post("/api/v1/auth/login", json={"email": view_email, "password": "patent2026"}).json()["access_token"]
    h_att = {"Authorization": f"Bearer {tok_att}", "X-Workspace-Id": org_ws["id"]}
    h_view = {"Authorization": f"Bearer {tok_view}", "X-Workspace-Id": org_ws["id"]}

    # Outsider in Firm Beta
    outsider = _register_user(f"ew_out_{suffix}@beta.test", "Outsider Beta", org_name=f"Beta {suffix}")

    # Create Ethical Wall confidential matter by Alice
    conf_matter = client.post(
        "/api/v1/matters",
        json={"name": f"Top Secret Matter {suffix}", "is_confidential": True},
        headers=h_a,
    )
    assert conf_matter.status_code == 200
    matter_id = conf_matter.json()["id"]

    # Unassigned colleague blocked from GET, PATCH, DELETE, Search, Saved-Doc
    assert client.get(f"/api/v1/matters/{matter_id}", headers=h_att).status_code == 403
    assert client.patch(f"/api/v1/matters/{matter_id}", json={"name": "Hijacked"}, headers=h_att).status_code == 403
    assert client.delete(f"/api/v1/matters/{matter_id}", headers=h_att).status_code == 403

    limiter.reset()
    assert (
        client.post(
            "/api/v1/search",
            json={"raw_claim": "A silicon anode battery", "project_id": matter_id},
            headers=h_att,
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/search/iterative",
            json={"raw_claim": "A silicon anode battery", "project_id": matter_id},
            headers=h_att,
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/saved-documents",
            json={"doc_id": "US10892482B2", "project_id": matter_id},
            headers=h_att,
        ).status_code
        == 403
    )

    # Non-existent project_id on saved-documents returns 404 (not silently dropped)
    assert (
        client.post(
            "/api/v1/saved-documents",
            json={"doc_id": "US10892482B2", "project_id": "nonexistent-matter-id"},
            headers=h_a,
        ).status_code
        == 404
    )

    # Cannot add outsider user from another firm onto matter
    assert (
        client.post(
            f"/api/v1/matters/{matter_id}/members",
            json={"user_id": outsider["user"]["id"], "role": "ATTORNEY"},
            headers=h_a,
        ).status_code
        == 403
    )

    # Authorized owner updates status to under_review (normalized uppercase)
    upd = client.patch(f"/api/v1/matters/{matter_id}", json={"status": "under_review"}, headers=h_a)
    assert upd.status_code == 200
    assert upd.json()["matter_status"] == "UNDER_REVIEW"

    # VIEWER blocked from save_document, create_matter, search
    assert client.post("/api/v1/saved-documents", json={"doc_id": "US10892482B2"}, headers=h_view).status_code == 403
    assert client.post("/api/v1/matters", json={"name": "Viewer Matter"}, headers=h_view).status_code == 403
    assert client.post("/api/v1/search", json={"raw_claim": "A battery."}, headers=h_view).status_code == 403


def test_confidential_mode_header_zero_egress_and_xss_export_and_ledger_integrity():
    """B7, B8, B9, B10: X-Confidential-Mode bypasses dense search, evidence stores hash/coords, XSS escaped, dedup works."""
    suffix = uuid.uuid4().hex[:6]
    user_data = _register_user(f"conf_{suffix}@firm.test", f"Conf Counsel <script>alert(1)</script> {suffix}", org_name=f"ConfOrg {suffix}")
    tok = user_data["access_token"]
    org_ws = next(
        w
        for w in client.get("/api/v1/workspaces", headers={"Authorization": f"Bearer {tok}"}).json()
        if w["workspace_type"] == "ORGANIZATION"
    )
    headers = {
        "Authorization": f"Bearer {tok}",
        "X-Workspace-Id": org_ws["id"],
        "X-Confidential-Mode": "true",
    }

    limiter.reset()
    from backend.app.retrieval.graph import bm25_retriever

    test_doc_ids = [f"VERIFIED-{suffix}", f"VERIFIED-FILLER1-{suffix}", f"VERIFIED-FILLER2-{suffix}"]
    with SessionLocal() as db:
        db.add(
            PatentDocument(
                id=test_doc_ids[0],
                publication_number=test_doc_ids[0],
                country="US",
                title="Verified Silicon-Carbon Anode Battery",
                abstract="A silicon-carbon battery anode comprising fluoroethylene carbonate electrolyte.",
                claims_text="1. A silicon-carbon battery anode comprising fluoroethylene carbonate.",
                claims_list=["1. A silicon-carbon battery anode comprising fluoroethylene carbonate."],
                description_text="[0001] A silicon-carbon battery anode comprising fluoroethylene carbonate.",
                cpc_codes=["H01M4/36"],
                verification_status="VERIFIED",
            )
        )
        for fid in test_doc_ids[1:]:
            db.add(
                PatentDocument(
                    id=fid,
                    publication_number=fid,
                    country="US",
                    title="Unrelated Optical Waveguide",
                    abstract="A photonic waveguide coupler for fiber optics.",
                    claims_text="1. A photonic waveguide coupler.",
                    claims_list=["1. A photonic waveguide coupler."],
                    description_text="[0001] A photonic waveguide coupler.",
                    cpc_codes=["G02B6/12"],
                    verification_status="VERIFIED",
                )
            )
        db.commit()
    bm25_retriever._load_corpus()

    try:
        xss_claim = 'A silicon-carbon battery anode <img src=x onerror=alert("xss")> comprising fluoroethylene carbonate.'
        with patch("backend.app.retrieval.graph.dense_retriever.search") as mock_dense:
            s_res = client.post("/api/v1/search", json={"raw_claim": xss_claim}, headers=headers)
            assert s_res.status_code == 200
            mock_dense.assert_not_called()

        body = s_res.json()
        assert body["latency_ms"] is not None
        assert body["pipeline_stage_status"].get("dense") == "SKIPPED_CONFIDENTIAL"
        search_id = body["search_id"]

        # Check Evidence Ledger row has SHA-256 hash and supports PARTIALLY_SUPPORTING + AuditLog
        ledger = client.get(f"/api/v1/evidence-ledger?search_id={search_id}", headers=headers).json()
        assert len(ledger) > 0
        assert ledger[0]["document_hash"] and ledger[0]["document_hash"] != "unknown"

        rev_res = client.post(
            f"/api/v1/evidence-ledger/{ledger[0]['id']}/review",
            json={"decision": "PARTIALLY_SUPPORTING", "notes": "Qualified disclosure"},
            headers=headers,
        )
        assert rev_res.status_code == 200
        assert rev_res.json()["attorney_review_status"] == "PARTIALLY_SUPPORTING"

        audits = client.get("/api/v1/organization/audit-logs?limit=25", headers=headers).json()
        assert any(a["action"] == "EVIDENCE_INTEGRITY_REVIEW" and a["resource_id"] == ledger[0]["id"] for a in audits)

        # Check HTML dossier export escapes untrusted markup
        html_res = client.get(f"/api/v1/searches/{search_id}/export?format=html", headers=headers)
        assert html_res.status_code == 200
        assert "<img src=x onerror=" not in html_res.text
        assert "<script>alert(1)</script>" not in html_res.text
        assert "&lt;img src=x" in html_res.text

        # Saved documents deduplication within same workspace/doc/project scope
        d1 = client.post("/api/v1/saved-documents", json={"doc_id": "US10892482B2"}, headers=headers)
        d2 = client.post("/api/v1/saved-documents", json={"doc_id": "US10892482B2"}, headers=headers)
        assert d1.status_code == 200 and d2.status_code == 200
        assert d1.json()["id"] == d2.json()["id"]

        # Compare & Multi-Claim-Map edge validations
        assert client.post("/api/v1/patents/compare", json={"doc_ids": ["US10892482B2", "US10892482B2"]}, headers=headers).status_code == 400
        assert client.post("/api/v1/patents/multi-claim-map", json={"raw_claim": "A battery.", "doc_ids": ["NO_SUCH_ID_999"]}, headers=headers).status_code == 404
        assert client.post("/api/v1/patents/multi-claim-map", json={"raw_claim": "A battery.", "doc_ids": []}, headers=headers).status_code == 400
        assert client.get("/api/v1/searches?limit=-1", headers=headers).status_code == 422
    finally:
        with SessionLocal() as db:
            db.query(PatentDocument).filter(PatentDocument.id.in_(test_doc_ids)).update(
                {"verification_status": "QUARANTINED"}, synchronize_session=False
            )
            db.commit()
        bm25_retriever._load_corpus()


def test_short_quote_coordinate_locator_and_clean_analyzer_quotes():
    """B8: Short quotes (<30 chars) find non-zero char offsets, and analyzer quotes never include section headers."""
    with SessionLocal() as db:
        doc = db.query(PatentDocument).filter(PatentDocument.id == "US10892482B2").first()
        assert doc is not None
        short_phrase = str(doc.abstract or "")[12:30]
        if len(short_phrase.strip()) >= 5 and " " in str(doc.abstract or ""):
            coords = locate_text_coordinates(short_phrase.strip(), doc)
            assert coords["literal_match"] is True
            assert coords["section"] == "ABSTRACT"
            assert coords["char_start"] > 0
            assert coords["char_end"] > coords["char_start"]

        analyzer = EvidenceAnalyzer()
        text_dict = analyzer._get_full_patent_text("US10892482B2")
        elem = ClaimElement(
            element_id="el-1",
            text="silicon anode with fluoroethylene carbonate electrolyte",
            element_type="chemical",
            technical_terms=["silicon", "anode", "fluoroethylene"],
        )
        ev = analyzer._deterministic_evidence_mapping(elem, text_dict)
        if ev.exact_quote:
            assert "--- ABSTRACT ---" not in ev.exact_quote
            assert "--- CLAIMS ---" not in ev.exact_quote
            assert "--- DESCRIPTION ---" not in ev.exact_quote


def test_p0_quarantined_corpus_excluded_from_search_and_explore():
    """P0.1: Unverified/QUARANTINED records must not enter search results or explore, and snapshot is preserved."""
    assert os.path.exists("data/quarantine/legacy_corpus_snapshot.json")
    suffix = uuid.uuid4().hex[:6]
    reg = _register_user(f"corp_{suffix}@firm.test", "Corpus Auditor", org_name=f"CorpOrg {suffix}")
    headers = {"Authorization": f"Bearer {reg['access_token']}"}

    explore_res = client.get("/api/v1/patents/explore?limit=50", headers=headers)
    assert explore_res.status_code == 200
    assert explore_res.json() == []

    limiter.reset()
    search_res = client.post(
        "/api/v1/search",
        json={"raw_claim": "A silicon-graphite composite anode with fluoroethylene carbonate"},
        headers=headers,
    )
    assert search_res.status_code == 200
    assert search_res.json()["results"] == []


def test_p0_no_dev_key_default_and_production_config_fails_closed():
    """P0.2 & P0.4: No dev_key default; production startup fails closed on missing/weak secrets."""
    import pytest as _pytest

    from backend.app.config import Settings

    default_cfg = Settings()
    assert default_cfg.API_KEY != "dev_key"
    assert default_cfg.API_AUTH_TOKEN != "dev_key"

    bad_prod = Settings(ENVIRONMENT="production", JWT_SECRET_KEY="", DATABASE_URL="postgresql+psycopg://u:p@h/db")
    with _pytest.raises(RuntimeError, match="JWT_SECRET_KEY"):
        bad_prod.validate_production_config()

    bad_dev_key = Settings(
        ENVIRONMENT="production",
        JWT_SECRET_KEY="a" * 40,
        API_KEY="dev_key",
        DATABASE_URL="postgresql+psycopg://u:p@h/db",
    )
    with _pytest.raises(RuntimeError, match="dev_key"):
        bad_dev_key.validate_production_config()


def test_p0_password_reset_token_never_exposed_and_hashed_single_use():
    """P0.3: Reset token is never returned by API, stored hashed, and single-use."""
    import hashlib
    import secrets

    suffix = uuid.uuid4().hex[:6]
    email = f"reset_{suffix}@firm.test"
    _register_user(email, "Reset User", password="OldPassword123!")

    forgot = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 200
    assert "reset_token" not in forgot.json()

    # Issue a known raw token -> store only SHA-256 hash in DB
    raw_token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    with SessionLocal() as db:
        u = db.query(User).filter(User.email == email).first()
        assert u is not None
        u.password_reset_token = token_hash
        db.commit()

    # Reset succeeds once with raw_token
    ok_reset = client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "NewPassword456!"})
    assert ok_reset.status_code == 200

    # Reusing the same token fails
    reuse_reset = client.post("/api/v1/auth/reset-password", json={"token": raw_token, "new_password": "Another789!"})
    assert reuse_reset.status_code == 400

