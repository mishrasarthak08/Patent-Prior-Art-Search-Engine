"""
PostgreSQL integration: migrations, row-level security with a non-privileged role, tenant
context isolation across pooled connections, and pg_dump/pg_restore backups.

Requires TEST_DATABASE_ADMIN_URL (a superuser URL on a disposable server), e.g.
    docker run -d --name pase_test_pg -e POSTGRES_PASSWORD=pase-test -p 127.0.0.1:55440:5432 postgres:16-alpine
    TEST_DATABASE_ADMIN_URL=postgresql://postgres:pase-test@127.0.0.1:55440/postgres pytest -m postgres
CI provides it through a service container. Without it these tests fail rather than pass silently.
"""

from __future__ import annotations

import os
import shutil
import uuid
from collections.abc import Iterator

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.exc import ProgrammingError

from backend.app.db.session import SessionLocal, bind_tenant
from backend.app.main import create_app
from tests.conftest import CLAIM, Api, make_settings

pytestmark = pytest.mark.postgres

ADMIN = os.environ.get("TEST_DATABASE_ADMIN_URL")


def _url(user: str, pw: str, db: str) -> str:
    base = ADMIN.split("@", 1)[1].rsplit("/", 1)[0]  # type: ignore[union-attr]
    return f"postgresql+psycopg://{user}:{pw}@{base}/{db}"


@pytest.fixture
def pg() -> Iterator[dict[str, str]]:
    if not ADMIN:
        pytest.fail("TEST_DATABASE_ADMIN_URL is not set (run with -m 'not postgres' to deselect explicitly)")
    tag = uuid.uuid4().hex[:8]
    db, owner, app = f"pase_it_{tag}", f"pase_owner_{tag}", f"pase_app_{tag}"

    def ddl(dbname: str, *stmts: str) -> None:
        url = ADMIN.rsplit("/", 1)[0] + "/" + dbname  # type: ignore[union-attr]
        with psycopg.connect(url, autocommit=True) as conn:
            for stmt in stmts:
                conn.execute(stmt)  # type: ignore[arg-type]

    ddl(
        "postgres",
        f"CREATE ROLE {owner} LOGIN PASSWORD 'o' NOSUPERUSER NOBYPASSRLS",
        f"CREATE ROLE {app} LOGIN PASSWORD 'a' NOSUPERUSER NOBYPASSRLS",
        f"CREATE DATABASE {db} OWNER {owner}",
    )
    ddl(
        db,
        f"ALTER SCHEMA public OWNER TO {owner}",
        f"GRANT USAGE ON SCHEMA public TO {app}",
        f"ALTER DEFAULT PRIVILEGES FOR ROLE {owner} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO {app}",
    )
    yield {"app": _url(app, "a", db), "owner": _url(owner, "o", db), "db": db}
    ddl(
        "postgres",
        f"DROP DATABASE IF EXISTS {db} WITH (FORCE)",
        f"DROP ROLE IF EXISTS {app}",
        f"DROP ROLE IF EXISTS {owner}",
    )


@pytest.fixture
def pg_app(pg, tmp_path) -> Iterator[TestClient]:
    os.environ["DEV_SECRET_PATH"] = str(tmp_path / "s")
    s = make_settings(
        tmp_path, DATABASE_URL=pg["app"], DATABASE_ADMIN_URL=pg["owner"], DB_POOL_SIZE=1, DB_MAX_OVERFLOW=0
    )
    with TestClient(create_app(s)) as c:
        yield c


def test_rls_policies_hold_for_the_application_role(pg_app, pg):
    researcher = Api(TestClient(pg_app.app)).login("researcher")
    partner = Api(TestClient(pg_app.app)).login("partner")
    sid = researcher.post("/api/v1/search", json={"claim": CLAIM, "top_k": 3}).json()["search_id"]
    assert partner.post("/api/v1/search", json={"claim": CLAIM, "top_k": 3}).status_code == 200
    raw = create_engine(pg["app"])
    with raw.connect() as c:
        # no tenant bound: the application role sees no tenant rows at all
        assert c.execute(text("SELECT count(*) FROM search_executions")).scalar() == 0
        assert c.execute(text("SELECT count(*) FROM evidence_mappings")).scalar() == 0
        assert c.execute(text("SELECT count(*) FROM projects")).scalar() == 0
        c.commit()
        # bound to the researcher's workspace: only that workspace's rows
        with c.begin():
            c.execute(text("SELECT set_config('app.current_workspace_id', :w, true)"), {"w": researcher.workspace_id})
            rows = c.execute(text("SELECT id, workspace_id FROM search_executions")).all()
            assert [r[0] for r in rows] == [sid] and {r[1] for r in rows} == {researcher.workspace_id}
            with pytest.raises(ProgrammingError):  # WITH CHECK rejects writes into another tenant
                with c.begin_nested():
                    c.execute(text("UPDATE search_executions SET workspace_id = :o"), {"o": partner.workspace_id})
        # set_config(..., true) is transaction-local: nothing survives the commit
        c.commit()
        assert c.execute(text("SELECT count(*) FROM search_executions")).scalar() == 0
        assert c.execute(text("SELECT current_setting('app.current_workspace_id', true)")).scalar() in ("", None)
        role = c.execute(text("SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = current_user")).scalar()
        assert role is False
    raw.dispose()


def test_tenant_context_does_not_leak_across_pooled_sessions(pg_app):
    researcher = Api(TestClient(pg_app.app)).login("researcher")
    researcher.post("/api/v1/search", json={"claim": CLAIM, "top_k": 2})
    # pool_size=1, so both sessions use the same physical connection
    with SessionLocal() as s1:
        bind_tenant(s1, researcher.workspace_id)
        assert s1.execute(text("SELECT count(*) FROM search_executions")).scalar() == 1
        s1.commit()
        assert s1.execute(text("SELECT count(*) FROM search_executions")).scalar() == 1  # re-applied after commit
    with SessionLocal() as s2:
        assert s2.execute(text("SELECT count(*) FROM search_executions")).scalar() == 0


def test_postgres_backup_and_restore(pg, pg_app, tmp_path):
    if not shutil.which("pg_dump"):
        pytest.fail("pg_dump is not installed")
    from backend.app.db.backup_restore import backup_postgres, restore_postgres

    researcher = Api(TestClient(pg_app.app)).login("researcher")
    researcher.post("/api/v1/matters", json={"name": "Backed up"})
    # Backups need a role that bypasses RLS (FORCE RLS makes pg_dump refuse rather than drop rows);
    # deploy/postgres/init-roles.sh defines pase_backup for this. Here the server superuser plays that role.
    backup_url = ADMIN.rsplit("/", 1)[0] + "/" + pg["db"]  # type: ignore[union-attr]
    with pytest.raises(RuntimeError, match="row-level security"):
        backup_postgres(pg["owner"], tmp_path / "bk-owner")
    info = backup_postgres(backup_url, tmp_path / "bk")
    eng = create_engine(pg["owner"])
    with eng.begin() as c:
        c.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
        c.execute(text("DELETE FROM projects WHERE name = 'Backed up'"))
    restore_postgres(info["path"], backup_url)
    with eng.begin() as c:
        c.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
        assert c.execute(text("SELECT count(*) FROM projects WHERE name = 'Backed up'")).scalar() == 1
    eng.dispose()


def test_production_refuses_a_runtime_role_that_bypasses_rls(pg, tmp_path):
    from backend.app.db.session import configure_database, dispose_database, runtime_role_bypasses_rls
    from backend.app.main import ConfigurationError

    superuser = "postgresql+psycopg://" + ADMIN.split("://", 1)[1].rsplit("/", 1)[0] + "/" + pg["db"]  # type: ignore[union-attr]
    configure_database(pg["app"])
    try:
        assert runtime_role_bypasses_rls() is False
    finally:
        dispose_database()

    s = make_settings(
        tmp_path,
        ENVIRONMENT="production",
        DATABASE_URL=superuser,
        DEMO_MODE=False,
        EMAIL_BACKEND="smtp",
        SMTP_HOST="smtp.example.invalid",
        CORPUS_MODE="authentic",
        FRONTEND_URL="https://pase.example.invalid",
        CORS_ORIGINS=["https://pase.example.invalid"],
    )
    with pytest.raises(ConfigurationError, match="bypasses row-level security"):
        with TestClient(create_app(s)):
            pass
