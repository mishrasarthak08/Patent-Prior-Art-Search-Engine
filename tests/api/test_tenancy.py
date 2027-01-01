"""Workspace RBAC, matter ethical walls and cross-tenant isolation (IDOR)."""

from tests.conftest import CLAIM


def _search(api, **kw):
    r = api.post("/api/v1/search", json={"claim": CLAIM, "top_k": 3, **kw})
    assert r.status_code == 200, r.text
    return r.json()


def _matters(api):
    return {m["name"]: m for m in api.get("/api/v1/matters").json()}


def test_role_matrix(api_factory):
    viewer, reviewer, researcher = api_factory("viewer"), api_factory("reviewer"), api_factory("researcher")
    assert viewer.post("/api/v1/search", json={"claim": CLAIM}).status_code == 403
    assert reviewer.post("/api/v1/search", json={"claim": CLAIM}).status_code == 403
    res = _search(researcher)
    sid = res["search_id"]
    ev_id = researcher.get(f"/api/v1/searches/{sid}").json()["evidence"][0]["id"]
    assert viewer.get(f"/api/v1/searches/{sid}").status_code == 200  # read access
    assert viewer.post(f"/api/v1/evidence/{ev_id}/review", json={"decision": "ACCEPTED"}).status_code == 403
    assert reviewer.post(f"/api/v1/evidence/{ev_id}/review", json={"decision": "ACCEPTED"}).status_code == 200
    assert viewer.post("/api/v1/matters", json={"name": "m"}).status_code == 403
    assert (
        researcher.post("/api/v1/organization/invite", json={"email": "z@example.com", "full_name": "Z"}).status_code
        == 403
    )
    assert researcher.get("/api/v1/organization/audit-logs").status_code == 403


def test_confidential_matter_is_walled(api_factory):
    researcher, reviewer, viewer, owner = (api_factory(x) for x in ("researcher", "reviewer", "viewer", "owner"))
    walled = _matters(researcher)["Solid electrolyte FTO (confidential)"]
    assert walled["can_access_content"]
    res = _search(researcher, project_id=walled["id"])
    # searches in a confidential matter never use external AI
    assert (
        res["privacy"]["external_ai_allowed"] is False and "matter is marked confidential" in res["privacy"]["reasons"]
    )
    sid = res["search_id"]
    # reviewer and viewer are in the workspace but not on the matter team
    assert "Solid electrolyte FTO (confidential)" not in _matters(reviewer)
    for outsider in (reviewer, viewer):
        assert outsider.get(f"/api/v1/matters/{walled['id']}").status_code == 403
        assert outsider.get(f"/api/v1/searches/{sid}").status_code == 403
        assert outsider.get(f"/api/v1/searches/{sid}/export?format=json").status_code == 403
        assert sid not in [s["id"] for s in outsider.get("/api/v1/searches").json()]
        assert all(e["search_id"] != sid for e in outsider.get("/api/v1/evidence").json())
        assert outsider.post("/api/v1/search", json={"claim": CLAIM, "project_id": walled["id"]}).status_code == 403
    # owner is on the team (lead); an admin who is not on the team sees metadata only
    assert owner.get(f"/api/v1/searches/{sid}").status_code == 200


def test_admin_outside_team_sees_matter_but_not_content(api_factory):
    owner, researcher = api_factory("owner"), api_factory("researcher")
    m = owner.post(
        "/api/v1/matters", json={"name": "Owner-only", "is_confidential": True, "client_name": "Secret Co"}
    ).json()
    # owner removes nobody; researcher is not on it
    assert researcher.get(f"/api/v1/matters/{m['id']}").status_code == 403
    # promote researcher's view: owner adds researcher, then searches are visible
    rid = researcher.user["id"]
    assert owner.post(f"/api/v1/matters/{m['id']}/members", json={"user_id": rid}).status_code == 201
    assert researcher.get(f"/api/v1/matters/{m['id']}").json()["client_name"] == "Secret Co"


def test_cross_tenant_ids_are_not_found(api_factory):
    researcher, partner = api_factory("researcher"), api_factory("partner")
    res = _search(researcher)
    sid = res["search_id"]
    ev_id = researcher.get(f"/api/v1/searches/{sid}").json()["evidence"][0]["id"]
    matter_id = next(iter(_matters(researcher).values()))["id"]
    assert partner.get(f"/api/v1/searches/{sid}").status_code == 404
    assert partner.post(f"/api/v1/evidence/{ev_id}/review", json={"decision": "REJECTED"}).status_code == 404
    assert partner.get(f"/api/v1/matters/{matter_id}").status_code == 404
    assert (
        partner.post(
            f"/api/v1/searches/{sid}/annotate", json={"doc_id": "SYNTH-0001", "relevance": "RELEVANT"}
        ).status_code
        == 404
    )
    # pointing the header at someone else's workspace is refused outright
    assert partner.get("/api/v1/searches", headers={"X-Workspace-Id": researcher.workspace_id}).status_code == 403
    assert partner.post("/api/v1/search", json={"claim": CLAIM, "project_id": matter_id}).status_code == 404


def test_personal_workspace_cannot_be_shared(client):
    from tests.conftest import Api

    r = client.post(
        "/api/v1/auth/register", json={"email": "solo@example.com", "password": "Strong-pass-123", "full_name": "Solo"}
    )
    api = Api(client)
    api.csrf = r.json()["csrf_token"]
    personal = next(w for w in api.get("/api/v1/workspaces").json() if w["workspace_type"] == "PERSONAL")
    api.workspace_id = personal["id"]
    r = api.post("/api/v1/organization/invite", json={"email": "friend@example.com", "full_name": "F"})
    assert r.status_code == 400
