"""Health, readiness, system status, privacy manifest and public demo info."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import text

from backend.app.api.deps import current_user
from backend.app.db.models import User
from backend.app.db.session import SessionLocal

router = APIRouter(tags=["system"])


@router.get("/health")
def health() -> dict[str, str]:
    """Liveness: the process is up. Does not touch dependencies."""
    return {"status": "ok"}


@router.get("/ready")
def ready(request: Request, response: Response) -> dict[str, Any]:
    """
    Readiness: database reachable and corpus loaded. Dense retrieval still building is reported
    but does not make the service unready (searches run lexical-only and say so).
    """
    checks: dict[str, Any] = {}
    ok = True
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception as exc:  # noqa: BLE001 - any failure means not ready; reported by type
        checks["database"] = f"error: {type(exc).__name__}"
        ok = False
    engine = getattr(request.app.state, "engine", None)
    docs = len(engine.snapshot) if engine and engine.snapshot else 0
    checks["corpus_documents"] = docs
    if docs == 0:
        ok = False
    checks["dense"] = engine.dense_state if engine else "n/a"
    if not ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {"status": "ready" if ok else "not_ready", "checks": checks}


@router.get("/api/v1/system/status")
def system_status(request: Request, _: User = Depends(current_user)) -> dict[str, Any]:
    s = request.app.state.settings
    engine = request.app.state.engine
    out = engine.status()
    out["environment"] = s.ENVIRONMENT
    out["demo_mode"] = s.DEMO_MODE
    out["corpus_load"] = getattr(request.app.state, "corpus_report", None)
    return out


@router.get("/api/v1/meta")
def meta(request: Request) -> dict[str, Any]:
    """Unauthenticated, non-sensitive facts the login page needs."""
    s = request.app.state.settings
    out: dict[str, Any] = {"version": s.APP_VERSION, "demo_mode": s.DEMO_MODE and not s.is_production}
    if out["demo_mode"]:
        from backend.app.services.demo import demo_accounts

        out["demo_accounts"] = demo_accounts()
        out["demo_password"] = s.DEMO_PASSWORD
    return out


@router.get("/api/v1/privacy/manifest")
def privacy_manifest(request: Request) -> dict[str, Any]:
    """What leaves the deployment, when, and what is stored. Generated from the live configuration."""
    s = request.app.state.settings
    engine = request.app.state.engine
    providers = []
    if engine.claims.gemini is not None:
        providers.append(
            {
                "provider": "Google Gemini API",
                "purpose": "claim decomposition (verified verbatim) and HyDE query expansion",
                "data_sent": "claim text and limitation text",
                "used_when": "external AI allowed for the request",
            }
        )
    if engine.cohere is not None:
        providers.append(
            {
                "provider": "Cohere Rerank API",
                "purpose": "candidate reranking (only if RERANKER_PROVIDER=cohere)",
                "data_sent": "limitation text and public patent passages",
                "used_when": "external AI allowed for the request",
            }
        )
    return {
        "external_ai_policy": s.EXTERNAL_AI_POLICY,
        "configured_external_providers": providers,
        "local_processing": [
            "BM25 lexical retrieval (in process)",
            f"embeddings: {s.EMBEDDING_MODEL} (local ONNX model)"
            if s.EMBEDDING_PROVIDER == "local"
            else "embeddings disabled",
            {
                "local": f"reranking: {s.RERANKER_MODEL} (local ONNX model)",
                "cohere": "reranking: Cohere API (external; gated as above)",
                "none": "reranking disabled (hybrid fusion order is final)",
            }[s.RERANKER_PROVIDER],
            "evidence analysis and quote verification (in process)",
        ],
        "confidential_mode": {
            "triggers": [
                "X-Confidential-Mode: true header",
                "search within a confidential matter",
                "EXTERNAL_AI_POLICY=deny",
            ],
            "guarantee": "no claim-derived data is sent to any external AI provider; every provider call passes a gate that raises before network I/O",
            "does_not_imply": "ephemeral storage; results are still saved unless the request is ephemeral",
        },
        "ephemeral_mode": {
            "trigger": '"ephemeral": true in the search request',
            "guarantee": "the claim, results and evidence are not written to the database; the audit log keeps only a SHA-256 of the claim",
            "does_not_imply": "no external AI processing; combine with confidential mode for both",
        },
        "logging": "application logs and audit logs never contain claim text; claim text is never placed in URLs",
        "retention": "saved searches are kept until deleted by their author or a workspace admin; account deletion removes personal workspaces",
    }
