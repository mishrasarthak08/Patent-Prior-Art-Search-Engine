"""
Shared fixtures.

Every test app gets its own temporary SQLite database, email spool and dev secret, runs the real
lifespan (migrations, demo seeding, corpus load) and never reads the developer's .env file.
External providers are disabled unless a test injects a mock transport.
"""

from __future__ import annotations

import os

os.environ.setdefault("PASE_BCRYPT_ROUNDS", "4")

from collections.abc import Callable, Iterator  # noqa: E402
from pathlib import Path  # noqa: E402
from typing import Any  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.app.config import Settings  # noqa: E402
from backend.app.main import create_app  # noqa: E402

REPO = Path(__file__).resolve().parents[1]
DEMO_PASSWORD = "demo-password-2026"
DEMO = {
    "owner": "owner@demo.example.com",
    "researcher": "researcher@demo.example.com",
    "reviewer": "reviewer@demo.example.com",
    "viewer": "viewer@demo.example.com",
    "partner": "partner@demo.example.com",
}
CLAIM = (
    "1. A lithium secondary battery comprising: a positive electrode including a lithium nickel manganese cobalt "
    "oxide having a nickel content of at least 80 mol%; a negative electrode comprising graphite; and an "
    "electrolyte solution comprising fluoroethylene carbonate in an amount of 1 to 5 wt%."
)


def make_settings(tmp_path: Path, **overrides: Any) -> Settings:
    values: dict[str, Any] = dict(
        ENVIRONMENT="test",
        DATABASE_URL=f"sqlite:///{tmp_path}/app.db",
        QDRANT_PATH=str(tmp_path / "qdrant"),
        QDRANT_URL=None,
        CORPUS_MODE="synthetic",
        SYNTHETIC_FIXTURES_PATH=str(REPO / "data/fixtures/synthetic_patents.json"),
        BUILD_DENSE_INDEX_ON_STARTUP=False,
        EMBEDDING_PROVIDER="none",
        RERANKER_PROVIDER="none",
        EMAIL_BACKEND="spool",
        EMAIL_SPOOL_DIR=str(tmp_path / "mail"),
        JWT_SECRET_KEY="test-secret-" + "x" * 40,
        DEMO_MODE=True,
        DEMO_PASSWORD=DEMO_PASSWORD,
        GOOGLE_API_KEY=None,
        COHERE_API_KEY=None,
        EXTERNAL_AI_POLICY="allow",
        MODEL_CACHE_DIR=str(REPO / "data/models"),
        LOG_LEVEL="WARNING",
    )
    values.update(overrides)
    return Settings(_env_file=None, **values)  # type: ignore[call-arg]


class Api:
    """TestClient wrapper that sends the CSRF header and the active workspace automatically."""

    def __init__(self, client: TestClient) -> None:
        self.client = client
        self.csrf: str | None = None
        self.workspace_id: str | None = None
        self.user: dict[str, Any] | None = None

    def _headers(self, extra: dict[str, str] | None) -> dict[str, str]:
        h: dict[str, str] = {}
        if self.csrf:
            h["X-CSRF-Token"] = self.csrf
        if self.workspace_id:
            h["X-Workspace-Id"] = self.workspace_id
        h.update(extra or {})
        return h

    def login(self, who: str, password: str = DEMO_PASSWORD) -> Api:
        email = DEMO.get(who, who)
        self.client.cookies.clear()
        r = self.client.post("/api/v1/auth/login", json={"email": email, "password": password})
        assert r.status_code == 200, r.text
        body = r.json()
        self.csrf = body["csrf_token"]
        self.user = body["user"]
        self.workspace_id = body["user"]["default_workspace_id"]
        return self

    def get(self, url: str, headers: dict[str, str] | None = None, **kw: Any) -> Any:
        return self.client.get(url, headers=self._headers(headers), **kw)

    def post(self, url: str, headers: dict[str, str] | None = None, **kw: Any) -> Any:
        return self.client.post(url, headers=self._headers(headers), **kw)

    def patch(self, url: str, headers: dict[str, str] | None = None, **kw: Any) -> Any:
        return self.client.patch(url, headers=self._headers(headers), **kw)

    def delete(self, url: str, headers: dict[str, str] | None = None, **kw: Any) -> Any:
        return self.client.delete(url, headers=self._headers(headers), **kw)


@pytest.fixture
def settings_factory(tmp_path: Path) -> Callable[..., Settings]:
    os.environ["DEV_SECRET_PATH"] = str(tmp_path / "dev_secret")
    return lambda **kw: make_settings(tmp_path, **kw)


@pytest.fixture
def app_factory(settings_factory: Callable[..., Settings]) -> Iterator[Callable[..., TestClient]]:
    clients: list[TestClient] = []

    def make(**overrides: Any) -> TestClient:
        app = create_app(settings_factory(**overrides))
        client = TestClient(app)
        client.__enter__()
        clients.append(client)
        return client

    yield make
    for c in clients:
        c.__exit__(None, None, None)


@pytest.fixture
def client(app_factory: Callable[..., TestClient]) -> TestClient:
    return app_factory()


@pytest.fixture
def api(client: TestClient) -> Api:
    return Api(client)


@pytest.fixture
def api_factory(client: TestClient) -> Callable[[str], Api]:
    """Several logged-in users against the same app (each with its own cookie jar)."""

    def make(who: str) -> Api:
        c = TestClient(client.app)
        return Api(c).login(who)

    return make
