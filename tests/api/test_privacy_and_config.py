"""Zero-egress guarantees with external providers configured, and fail-closed production config."""

import json

import httpx
import pytest
from sqlalchemy.exc import OperationalError

from backend.app.config import Settings
from backend.app.main import ConfigurationError, create_app
from backend.app.providers.external import CohereRerankClient, GeminiClient
from tests.conftest import CLAIM, Api, make_settings


class Recorder:
    def __init__(self):
        self.requests: list[httpx.Request] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if "cohere" in str(request.url):
            body = json.loads(request.content)
            return httpx.Response(
                200, json={"results": [{"index": i, "relevance_score": 0.5} for i in range(len(body["documents"]))]}
            )
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "{}"}]}}]})


class FakeLocal:
    def score_pairs(self, pairs):
        return [0.0 for _ in pairs]


@pytest.fixture
def providers(app_factory):
    client = app_factory(GOOGLE_API_KEY="g-key", COHERE_API_KEY="c-key", RERANKER_PROVIDER="cohere")
    rec = Recorder()
    eng = client.app.state.engine
    gate = client.app.state.gate
    eng.claims.gemini = GeminiClient("g-key", "m", gate, 5, transport=httpx.MockTransport(rec))
    eng.cohere = CohereRerankClient("c-key", "m", gate, 5, transport=httpx.MockTransport(rec))
    eng.local_reranker = FakeLocal()
    return client, rec


def test_external_providers_are_used_when_allowed(providers):
    client, rec = providers
    api = Api(client).login("researcher")
    res = api.post("/api/v1/search", json={"claim": CLAIM, "top_k": 3}).json()
    assert rec.requests, "expected provider calls when external AI is allowed"
    assert res["privacy"]["external_calls_attempted"] == len(rec.requests)
    assert res["stages"]["rerank"]["provider"] == "cohere-rerank"


@pytest.mark.parametrize("mode", ["header", "matter", "iterative"])
def test_confidential_requests_make_zero_external_calls(providers, mode):
    client, rec = providers
    api = Api(client).login("researcher")
    body = {"claim": CLAIM, "top_k": 3}
    headers = {}
    url = "/api/v1/search"
    if mode in ("header", "iterative"):
        headers["X-Confidential-Mode"] = "true"
    if mode == "iterative":
        url = "/api/v1/search/iterative"
    if mode == "matter":
        body["project_id"] = next(m["id"] for m in api.get("/api/v1/matters").json() if m["is_confidential"])
    res = api.post(url, json=body, headers=headers).json()
    assert rec.requests == []
    assert res["privacy"]["external_ai_allowed"] is False and res["privacy"]["external_calls_attempted"] == 0
    assert res["stages"]["rerank"]["status"] == "COMPLETED" and "local" in res["stages"]["rerank"]["provider"]
    assert "blocked by privacy policy" in (res["stages"]["rerank"]["detail"] or "")
    assert client.app.state.gate.attempts == {}


def test_platform_deny_policy_blocks_everything(app_factory):
    client = app_factory(GOOGLE_API_KEY="g-key", EXTERNAL_AI_POLICY="deny")
    rec = Recorder()
    client.app.state.engine.claims.gemini = GeminiClient(
        "g-key", "m", client.app.state.gate, 5, transport=httpx.MockTransport(rec)
    )
    api = Api(client).login("researcher")
    res = api.post("/api/v1/search", json={"claim": CLAIM}).json()
    assert rec.requests == [] and "platform policy denies external AI" in res["privacy"]["reasons"]


def test_privacy_manifest_reflects_configuration(providers):
    client, _ = providers
    m = client.get("/api/v1/privacy/manifest").json()
    assert {p["provider"] for p in m["configured_external_providers"]} == {"Google Gemini API", "Cohere Rerank API"}
    assert "does_not_imply" in m["confidential_mode"] and "does_not_imply" in m["ephemeral_mode"]


@pytest.mark.parametrize(
    "overrides,needle",
    [
        ({"DATABASE_URL": "sqlite:///x.db"}, "SQLite"),
        ({"DEMO_MODE": True}, "DEMO_MODE"),
        ({"JWT_SECRET_KEY": "short"}, "JWT_SECRET_KEY"),
        ({"CORS_ORIGINS": ["*"]}, "CORS"),
        ({"EMAIL_BACKEND": "spool"}, "EMAIL_BACKEND"),
        ({"CORPUS_MODE": "synthetic"}, "CORPUS_MODE"),
    ],
)
def test_production_configuration_fails_closed(tmp_path, overrides, needle):
    good = dict(
        ENVIRONMENT="production",
        DATABASE_URL="postgresql://u:p@db/x",
        DEMO_MODE=False,
        JWT_SECRET_KEY="k" * 48,
        CORS_ORIGINS=["https://app.example.com"],
        EMAIL_BACKEND="smtp",
        SMTP_HOST="smtp.example.com",
        FRONTEND_URL="https://app.example.com",
        CORPUS_MODE="authentic",
    )
    assert Settings(_env_file=None, **good).config_problems() == []
    s = Settings(_env_file=None, **{**good, **overrides})
    problems = s.config_problems()
    assert any(needle in p for p in problems)
    from fastapi.testclient import TestClient

    with pytest.raises(ConfigurationError), TestClient(create_app(s)):
        pass


def test_no_sqlite_fallback_when_database_unreachable(tmp_path):
    from fastapi.testclient import TestClient

    s = make_settings(tmp_path, DATABASE_URL="postgresql://nobody:x@127.0.0.1:1/none")
    with pytest.raises(OperationalError), TestClient(create_app(s)):
        pass


def test_meta_exposes_demo_accounts_only_in_demo_mode(app_factory):
    assert app_factory().get("/api/v1/meta").json()["demo_mode"] is True
    off = app_factory(DEMO_MODE=False).get("/api/v1/meta").json()
    assert off["demo_mode"] is False and "demo_password" not in off


def test_request_size_and_claim_length_limits(app_factory):
    client = app_factory(MAX_REQUEST_BYTES=5000, MAX_CLAIM_CHARS=2000)
    api = Api(client).login("researcher")
    assert api.post("/api/v1/search", json={"claim": "a battery " * 1000}).status_code == 413
    assert api.post("/api/v1/search", json={"claim": "a battery comprising a cell " * 100}).status_code == 413


def test_validation_errors_do_not_echo_submitted_claim(api):
    api.login("researcher")
    r = api.post("/api/v1/search", json={"claim": "secret!", "top_k": 999})
    assert r.status_code == 422 and "secret!" not in r.text


def test_security_headers_and_readiness(client):
    r = client.get("/health")
    assert r.headers["x-content-type-options"] == "nosniff" and r.headers["x-frame-options"] == "DENY"
    ready = client.get("/ready").json()
    assert ready["status"] == "ready" and ready["checks"]["corpus_documents"] == 58
    assert client.get("/api/v1/searches").status_code == 401
