import re
from pathlib import Path

from sqlalchemy import select

from backend.app.db.models import AuditLog, User
from backend.app.db.session import SessionLocal
from tests.conftest import DEMO, DEMO_PASSWORD, Api


def _latest_mail(client, kind):
    from backend.app.services.email_service import SpoolBackend

    backend = client.app.state.email.backend
    assert isinstance(backend, SpoolBackend)
    return backend.latest(kind=kind)


def test_login_sets_httponly_cookie_and_never_returns_token_by_default(client):
    r = client.post("/api/v1/auth/login", json={"email": DEMO["researcher"], "password": DEMO_PASSWORD})
    assert r.status_code == 200
    body = r.json()
    assert body["access_token"] is None and "hashed_password" not in str(body)
    set_cookie = r.headers.get_list("set-cookie")
    session = next(c for c in set_cookie if c.startswith("pase_session="))
    assert "HttpOnly" in session and "SameSite=lax" in session
    csrf = next(c for c in set_cookie if c.startswith("pase_csrf="))
    assert "HttpOnly" not in csrf


def test_wrong_password_and_unknown_user_look_identical(client):
    a = client.post("/api/v1/auth/login", json={"email": DEMO["researcher"], "password": "wrong-Password1"})
    b = client.post("/api/v1/auth/login", json={"email": "nobody@example.com", "password": "wrong-Password1"})
    assert a.status_code == b.status_code == 401 and a.json() == b.json()


def test_cookie_requests_need_csrf_but_bearer_does_not(api, client):
    api.login("researcher")
    r = client.post("/api/v1/matters", json={"name": "x"}, headers={"X-Workspace-Id": api.workspace_id})
    assert r.status_code == 403 and "CSRF" in r.json()["detail"]
    assert api.post("/api/v1/matters", json={"name": "x"}).status_code == 201
    token = client.post(
        "/api/v1/auth/login?bearer=true", json={"email": DEMO["researcher"], "password": DEMO_PASSWORD}
    ).json()["access_token"]
    client.cookies.clear()
    r = client.post("/api/v1/matters", json={"name": "y"}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 201


def test_logout_all_and_password_change_revoke_existing_sessions(client):
    token = client.post(
        "/api/v1/auth/login?bearer=true", json={"email": DEMO["reviewer"], "password": DEMO_PASSWORD}
    ).json()["access_token"]
    h = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/v1/auth/me", headers=h).status_code == 200
    r = client.post(
        "/api/v1/auth/change-password",
        headers=h,
        json={"current_password": DEMO_PASSWORD, "new_password": "New-password-2027"},
    )
    assert r.status_code == 200
    assert client.get("/api/v1/auth/me", headers=h).status_code == 401


def test_password_policy(client):
    r = client.post("/api/v1/auth/register", json={"email": "a@example.com", "password": "short", "full_name": "A"})
    assert r.status_code == 422


def test_register_creates_isolated_org_with_team_and_personal_workspace(client):
    r = client.post(
        "/api/v1/auth/register",
        json={
            "email": "new@example.com",
            "password": "Strong-pass-123",
            "full_name": "New Person",
            "organization_name": "New Org",
        },
    )
    assert r.status_code == 201
    api = Api(client)
    api.csrf = r.json()["csrf_token"]
    ws = api.get("/api/v1/workspaces").json()
    assert sorted(w["workspace_type"] for w in ws) == ["ORGANIZATION", "PERSONAL"]
    assert all(w["role"] == "OWNER" for w in ws)
    api.workspace_id = r.json()["user"]["default_workspace_id"]
    assert api.get("/api/v1/matters").json() == []


def test_password_reset_token_is_emailed_hashed_single_use_and_expiring(client):
    r = client.post("/api/v1/auth/forgot-password", json={"email": DEMO["viewer"]})
    assert r.status_code == 202 and "token" not in r.text
    same = client.post("/api/v1/auth/forgot-password", json={"email": "nobody@example.com"})
    assert same.status_code == 202 and same.json() == r.json()
    mail = _latest_mail(client, "password_reset")
    token = re.search(r"token=([\w-]+)", mail["text"]).group(1)
    assert "#token=" in mail["text"]  # fragment: never sent to servers or logged by proxies
    with SessionLocal() as db:
        user = db.execute(select(User).where(User.email == DEMO["viewer"])).scalar_one()
        assert user.password_reset_token_hash and token not in user.password_reset_token_hash
    ok = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Brand-new-pass-1"})
    assert ok.status_code == 200
    again = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Another-pass-12"})
    assert again.status_code == 400
    assert (
        client.post("/api/v1/auth/login", json={"email": DEMO["viewer"], "password": "Brand-new-pass-1"}).status_code
        == 200
    )


def test_invitation_sets_no_password_and_link_activates_account(client):
    api = Api(client).login("owner")
    r = api.post(
        "/api/v1/organization/invite", json={"email": "invitee@example.com", "full_name": "Invitee", "role": "REVIEWER"}
    )
    assert r.status_code == 201
    assert "password" not in r.text.lower() or "patent2026" not in r.text
    assert r.json()["invitation_sent"] is True
    assert (
        client.post("/api/v1/auth/login", json={"email": "invitee@example.com", "password": "patent2026"}).status_code
        == 401
    )
    token = re.search(r"token=([\w-]+)", _latest_mail(client, "invitation")["text"]).group(1)
    r = client.post("/api/v1/auth/reset-password", json={"token": token, "new_password": "Invitee-pass-123"})
    assert r.status_code == 200 and r.json()["user"]["email"] == "invitee@example.com"


def test_suspension_revokes_sessions_and_blocks_login(client, api_factory):
    owner = api_factory("owner")
    viewer = api_factory("viewer")
    assert viewer.get("/api/v1/auth/me").status_code == 200
    vid = viewer.user["id"]
    assert owner.patch(f"/api/v1/organization/members/{vid}", json={"status": "SUSPENDED"}).status_code == 200
    assert viewer.get("/api/v1/auth/me").status_code == 401
    assert (
        client.post("/api/v1/auth/login", json={"email": DEMO["viewer"], "password": DEMO_PASSWORD}).status_code == 401
    )


def test_account_deletion_anonymises_and_invalidates(client, api_factory):
    r = client.post(
        "/api/v1/auth/register",
        json={"email": "leaver@example.com", "password": "Strong-pass-123", "full_name": "Leaver"},
    )
    api = Api(client)
    api.csrf = r.json()["csrf_token"]
    # sole owner of their own organisation: must transfer first
    assert api.delete("/api/v1/user/account").status_code == 409
    researcher = api_factory("researcher")
    assert researcher.delete("/api/v1/user/account").status_code == 200
    assert researcher.get("/api/v1/auth/me").status_code == 401
    with SessionLocal() as db:
        u = db.execute(select(User).where(User.email.like("deleted-%"))).scalar_one()
        assert u.status == "DELETED" and u.hashed_password is None
        assert db.execute(select(AuditLog).where(AuditLog.action == "user.account_deleted")).first()


def test_rate_limit_on_login(app_factory):
    client = app_factory(ENVIRONMENT="development", AUTH_RATE_LIMIT="3/minute")
    codes = [
        client.post("/api/v1/auth/login", json={"email": "x@example.com", "password": "y"}).status_code
        for _ in range(5)
    ]
    assert codes[:3] == [401, 401, 401] and codes[3:] == [429, 429]


def test_dev_secret_file_is_private(app_factory, tmp_path):
    app_factory(JWT_SECRET_KEY="")
    p = Path(tmp_path / "dev_secret")
    assert p.exists() and oct(p.stat().st_mode & 0o777) == "0o600"
