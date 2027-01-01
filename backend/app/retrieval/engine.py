"""
RetrievalEngine: owns the corpus snapshot, indexes and model/provider clients.

Created once in the application lifespan (never at import time) and stored on ``app.state``.
Dense indexing runs in a background thread; until it completes, searches run lexical-only and
say so in their stage report.
"""

from __future__ import annotations

import logging
import threading
import time
from typing import Any

from backend.app.config import Settings
from backend.app.privacy.policy import ExternalAIGate
from backend.app.providers.external import CohereRerankClient, GeminiClient
from backend.app.retrieval.corpus_index import CorpusSnapshot, load_snapshot
from backend.app.retrieval.dense import DenseIndex, LocalEmbedder, make_qdrant_client
from backend.app.retrieval.query_understanding import ClaimAnalyzer
from backend.app.retrieval.rerank import LocalCrossEncoder

logger = logging.getLogger(__name__)

ENGINE_VERSION = "4.0.0"


class RetrievalEngine:
    def __init__(self, settings: Settings, gate: ExternalAIGate, searchable_statuses: tuple[str, ...] = ("AUTHENTIC",)):
        self.settings = settings
        self.gate = gate
        self.searchable_statuses = searchable_statuses
        self.snapshot: CorpusSnapshot | None = None
        self.dense: DenseIndex | None = None
        self.dense_state = "disabled" if settings.EMBEDDING_PROVIDER == "none" else "pending"
        self.dense_error: str | None = None
        self._dense_thread: threading.Thread | None = None
        self.loaded_at: float | None = None

        gemini = (
            GeminiClient(settings.GOOGLE_API_KEY, settings.GEMINI_MODEL, gate, settings.PROVIDER_TIMEOUT_S)
            if settings.GOOGLE_API_KEY
            else None
        )
        self.claims = ClaimAnalyzer(gemini)
        self.cohere = (
            CohereRerankClient(settings.COHERE_API_KEY, settings.COHERE_RERANK_MODEL, gate, settings.PROVIDER_TIMEOUT_S)
            if settings.COHERE_API_KEY
            else None
        )
        self.local_reranker = (
            LocalCrossEncoder(settings.RERANKER_MODEL, settings.MODEL_CACHE_DIR)
            if settings.RERANKER_PROVIDER in ("local", "cohere")
            else None
        )

    # -- lifecycle ---------------------------------------------------------------------------
    def load_corpus(self, db: Any) -> CorpusSnapshot:
        t0 = time.time()
        snap = load_snapshot(db, self.searchable_statuses)
        self.snapshot = snap  # atomic swap
        self.loaded_at = time.time()
        logger.info(
            "corpus snapshot loaded",
            extra={"documents": len(snap), "passages": len(snap.passages), "seconds": round(time.time() - t0, 2)},
        )
        return snap

    def start_dense_build(self, *, blocking: bool = False) -> None:
        if self.settings.EMBEDDING_PROVIDER == "none" or self.snapshot is None:
            return
        snapshot = self.snapshot

        def _run() -> None:
            try:
                self.dense_state = "building"
                if self.dense is None:
                    client = make_qdrant_client(
                        self.settings.QDRANT_URL, self.settings.QDRANT_PATH, self.settings.QDRANT_API_KEY
                    )
                    embedder = LocalEmbedder(self.settings.EMBEDDING_MODEL, self.settings.MODEL_CACHE_DIR)
                    self.dense = DenseIndex(
                        client, self.settings.QDRANT_COLLECTION, embedder, tuple(self.settings.DENSE_SECTIONS)
                    )
                self.dense.build(snapshot)
                self.dense_state = "ready"
            except Exception as exc:  # reported via /ready and every search's stage report
                self.dense_state = "failed"
                self.dense_error = f"{type(exc).__name__}: {exc}"
                logger.exception("dense index build failed")

        if blocking:
            _run()
        else:
            self._dense_thread = threading.Thread(target=_run, name="dense-index-build", daemon=True)
            self._dense_thread.start()

    def warm_reranker(self) -> None:
        if self.local_reranker is not None:
            try:
                self.local_reranker.score_pairs([("warm up", "warm up")])
            except Exception:
                logger.exception("local cross-encoder warm-up failed")

    # -- introspection -----------------------------------------------------------------------
    @property
    def dense_ready(self) -> bool:
        return self.dense_state == "ready" and self.dense is not None and self.dense.ready

    def status(self) -> dict[str, Any]:
        snap = self.snapshot
        progress = self.dense.progress if self.dense else (0, 0)
        return {
            "engine_version": ENGINE_VERSION,
            "corpus": {
                "documents": len(snap) if snap else 0,
                "passages": len(snap.passages) if snap else 0,
                "fingerprint": snap.fingerprint if snap else None,
                "searchable_statuses": list(self.searchable_statuses),
            },
            "lexical": {"state": "ready" if snap else "not_loaded"},
            "dense": {
                "state": self.dense_state,
                "provider": self.settings.EMBEDDING_PROVIDER,
                "model": self.settings.EMBEDDING_MODEL if self.settings.EMBEDDING_PROVIDER != "none" else None,
                "store": "qdrant-server" if self.settings.QDRANT_URL else "qdrant-embedded",
                "progress": {"done": progress[0], "total": progress[1]},
                "error": self.dense_error,
            },
            "reranker": {
                "provider": self.settings.RERANKER_PROVIDER,
                "model": self.settings.RERANKER_MODEL if self.local_reranker else None,
                "cohere_configured": self.cohere is not None,
            },
            "llm_decomposition": {"gemini_configured": self.claims.gemini is not None},
            "external_ai_policy": self.settings.EXTERNAL_AI_POLICY,
        }
