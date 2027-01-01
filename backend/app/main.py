"""
FastAPI application factory.

Nothing runs at import time: configuration is validated, the database configured and migrated,
demo accounts seeded (demo mode only), the corpus loaded and indexes started inside the
lifespan of the application created by ``create_app``.

Run:  uvicorn backend.app.main:app --port 8000
"""

from __future__ import annotations

import logging
import os
import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from asgi_correlation_id import CorrelationIdMiddleware
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from backend.app.api import auth, matters, organization, patents, search, system
from backend.app.config import Settings, get_settings
from backend.app.corpus.store import load_corpus_into_db
from backend.app.db.migrate import upgrade_to_head
from backend.app.db.session import SessionLocal, configure_database, dispose_database, runtime_role_bypasses_rls
from backend.app.logger import configure_logging
from backend.app.privacy.policy import ExternalAIGate
from backend.app.rate_limit import configure_limits, limiter
from backend.app.retrieval.engine import RetrievalEngine
from backend.app.services.demo import seed_demo
from backend.app.services.email_service import EmailService
from backend.app.services.searches import SearchRunner

logger = logging.getLogger(__name__)


class ConfigurationError(RuntimeError):
    pass


def _jwt_secret(settings: Settings) -> str:
    """Production must configure a strong secret; development persists a random one locally."""
    configured = settings.JWT_SECRET_KEY.strip()
    if len(configured) >= 32:
        return configured
    if settings.is_production:
        raise ConfigurationError("JWT_SECRET_KEY is required in production")
    path = Path(os.environ.get("DEV_SECRET_PATH", "data/.dev_jwt_secret"))
    if path.exists():
        return path.read_text().strip()
    secret = secrets.token_urlsafe(48)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(secret)
    path.chmod(0o600)
    return secret


class BodySizeLimitMiddleware:
    """Rejects request bodies larger than ``max_bytes`` (checked against Content-Length and while streaming)."""

    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        for name, value in scope.get("headers", []):
            if name == b"content-length" and value.isdigit() and int(value) > self.max_bytes:
                await JSONResponse({"detail": "Request body too large"}, status_code=413)(scope, receive, send)
                return
        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    raise _TooLarge()
            return message

        try:
            await self.app(scope, limited_receive, send)
        except _TooLarge:
            await JSONResponse({"detail": "Request body too large"}, status_code=413)(scope, receive, send)


class _TooLarge(Exception):
    pass


class SecurityHeadersMiddleware:
    def __init__(self, app: ASGIApp, hsts: bool) -> None:
        self.app = app
        self.hsts = hsts

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        async def send_wrapper(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                existing = {k.lower() for k, _ in headers}
                extra = {
                    b"x-content-type-options": b"nosniff",
                    b"x-frame-options": b"DENY",
                    b"referrer-policy": b"no-referrer",
                    b"permissions-policy": b"camera=(), microphone=(), geolocation=()",
                }
                if scope["path"].startswith("/api/"):
                    extra[b"cache-control"] = b"no-store"
                if self.hsts:
                    extra[b"strict-transport-security"] = b"max-age=63072000; includeSubDomains"
                headers += [(k, v) for k, v in extra.items() if k not in existing]
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_wrapper)


def _startup(app: FastAPI, settings: Settings) -> None:
    problems = settings.config_problems()
    if problems and settings.is_production:
        raise ConfigurationError("Unsafe production configuration: " + " ".join(problems))
    for p in problems:
        logger.warning("configuration warning", extra={"problem": p})

    app.state.settings = settings
    app.state.jwt_secret = _jwt_secret(settings)
    configure_limits(settings.AUTH_RATE_LIMIT, settings.SEARCH_RATE_LIMIT, enabled=settings.ENVIRONMENT != "test")

    configure_database(
        settings.normalized_database_url, pool_size=settings.DB_POOL_SIZE, max_overflow=settings.DB_MAX_OVERFLOW
    )
    if runtime_role_bypasses_rls():
        msg = "The runtime database role bypasses row-level security; connect as a role without BYPASSRLS."
        if settings.is_production:
            raise ConfigurationError(msg)
        logger.warning("configuration warning", extra={"problem": msg})
    if settings.DB_AUTO_MIGRATE:
        upgrade_to_head(settings.normalized_admin_url or settings.normalized_database_url)

    gate = ExternalAIGate()
    statuses = ("SYNTHETIC",) if settings.CORPUS_MODE == "synthetic" else ("AUTHENTIC",)
    engine = RetrievalEngine(settings, gate, searchable_statuses=statuses)
    app.state.gate = gate
    app.state.engine = engine
    app.state.search_runner = SearchRunner(engine, settings.MAX_CONCURRENT_SEARCHES, settings.SEARCH_DEADLINE_S)
    app.state.email = EmailService(settings)

    with SessionLocal() as db:
        if settings.DEMO_MODE and not settings.is_production:
            seed_demo(db, settings.DEMO_PASSWORD)
        report: dict[str, Any] = {}
        if settings.LOAD_CORPUS_ON_STARTUP:
            if settings.CORPUS_MODE == "synthetic":
                report = load_corpus_into_db(db, None, settings.SYNTHETIC_FIXTURES_PATH)
            else:
                report = load_corpus_into_db(db, settings.CORPUS_PATH, None)
            db.commit()
        app.state.corpus_report = report
        engine.load_corpus(db)
    if settings.BUILD_DENSE_INDEX_ON_STARTUP:
        engine.start_dense_build(blocking=False)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.LOG_LEVEL)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        _startup(app, settings)
        try:
            yield
        finally:
            dispose_database()

    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.APP_VERSION,
        lifespan=lifespan,
        docs_url=None if settings.is_production else "/docs",
        redoc_url=None,
        openapi_url=None if settings.is_production else "/openapi.json",
    )
    app.state.settings = settings
    app.state.limiter = limiter

    @app.exception_handler(RateLimitExceeded)
    async def _rate_limited(request: Request, exc: RateLimitExceeded) -> JSONResponse:
        return JSONResponse({"detail": "Too many requests; slow down"}, status_code=429, headers={"Retry-After": "60"})

    @app.exception_handler(RequestValidationError)
    async def _validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Echo locations and messages only, never the submitted values (which may be claim text).
        errors = [
            {"loc": list(e.get("loc", [])), "msg": e.get("msg", ""), "type": e.get("type", "")} for e in exc.errors()
        ]
        return JSONResponse({"detail": errors}, status_code=status.HTTP_422_UNPROCESSABLE_CONTENT)

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception) -> JSONResponse:
        logger.error("unhandled error", extra={"path": request.url.path, "error": type(exc).__name__}, exc_info=exc)
        return JSONResponse({"detail": "Internal server error"}, status_code=500)

    for r in (system.router, auth.router, organization.router, matters.router, search.router, patents.router):
        app.include_router(r)

    # Middleware (last added runs first).
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=[
            "Content-Type",
            "Authorization",
            "X-CSRF-Token",
            "X-Workspace-Id",
            "X-Confidential-Mode",
            "X-Request-ID",
        ],
        expose_headers=["X-Request-ID", "Content-Disposition"],
    )
    app.add_middleware(SecurityHeadersMiddleware, hsts=settings.is_production)
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=settings.MAX_REQUEST_BYTES)
    app.add_middleware(CorrelationIdMiddleware)
    return app


def __getattr__(name: str) -> Any:
    """``backend.app.main:app`` for uvicorn, created lazily so importing this module has no side effects."""
    if name == "app":
        instance = create_app()
        globals()["app"] = instance
        return instance
    raise AttributeError(name)
