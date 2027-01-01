"""
Passage-level dense retrieval with a local embedding model and Qdrant.

* Embeddings: fastembed ONNX model (default BAAI/bge-small-en-v1.5, 384-d) running in-process.
  No text leaves the machine, so dense retrieval remains available in confidential mode.
* Store: Qdrant, either embedded (``QdrantClient(path=...)``) for development or a server
  (``QDRANT_URL``) in containers/production.
* Payload per point: doc_id, passage_id, section, every classification prefix, publication date
  as an integer, country, family id and verification status, so filters are applied inside
  Qdrant. Results are then re-checked with ``corpus_index.passes_filters`` so lexical and dense
  retrieval share exactly one definition of eligibility.
* The collection records the corpus fingerprint and model it was built from in a companion
  ``<collection>__state`` collection. On mismatch the index is rebuilt; until it is ready the
  pipeline reports dense retrieval as UNAVAILABLE and runs lexical-only.
"""

from __future__ import annotations

import logging
import threading
import time
import uuid
from collections.abc import Callable
from contextlib import nullcontext
from dataclasses import dataclass
from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.http import models as qm

from backend.app.retrieval.corpus_index import CorpusSnapshot, passes_filters
from backend.app.retrieval.models import SearchFilters

logger = logging.getLogger(__name__)

_NS = uuid.UUID("5b8e2f9a-0c31-4c0e-9a77-2d8d3a9e6c11")
_MIN_PASSAGE_CHARS = 40
_MAX_PASSAGE_CHARS = 2000


# Bump when the payload layout changes so existing collections are rebuilt.
INDEX_SCHEMA = 2


def _date_int(d: str | None) -> int | None:
    return int(d.replace("-", "")) if d else None


@dataclass
class DenseHit:
    doc_id: str
    passage_id: str
    score: float


class LocalEmbedder:
    """Lazy wrapper around fastembed so that importing this module never downloads a model."""

    def __init__(self, model_name: str, cache_dir: str) -> None:
        self.model_name = model_name
        self.cache_dir = cache_dir
        self._model: Any = None
        self._lock = threading.Lock()

    def _get(self) -> Any:
        with self._lock:
            if self._model is None:
                from fastembed import TextEmbedding

                self._model = TextEmbedding(self.model_name, cache_dir=self.cache_dir)
            return self._model

    @property
    def dim(self) -> int:
        return len(self.embed_query("dimension probe"))

    def embed_query(self, text: str) -> list[float]:
        return [float(x) for x in next(iter(self._get().query_embed(text)))]

    def embed_passages(self, texts: list[str], batch_size: int = 64) -> list[list[float]]:
        return [[float(x) for x in v] for v in self._get().passage_embed(texts, batch_size=batch_size)]


class DenseIndex:
    def __init__(
        self,
        client: QdrantClient,
        collection: str,
        embedder: LocalEmbedder,
        sections: tuple[str, ...] = ("ABSTRACT", "CLAIM"),
    ) -> None:
        self.sections = tuple(sorted(sections))
        self.client = client
        self.collection = collection
        self.state_collection = f"{collection}__state"
        self.embedder = embedder
        self.ready = False
        self.status_detail = "not built"
        self.progress: tuple[int, int] = (0, 0)
        self._lock = threading.Lock()
        # Embedded (path-based) Qdrant is not designed for concurrent access; serialise its queries.
        self._query_lock: Any = (
            threading.Lock() if type(getattr(client, "_client", None)).__name__ == "QdrantLocal" else nullcontext()
        )

    # -- state -----------------------------------------------------------------------------
    def _read_state(self) -> dict[str, Any] | None:
        try:
            if not self.client.collection_exists(self.state_collection):
                return None
            pts = self.client.retrieve(self.state_collection, ids=[1], with_payload=True)
            return dict(pts[0].payload or {}) if pts else None
        except Exception:
            logger.warning("could not read dense index state", exc_info=True)
            return None

    def _write_state(self, state: dict[str, Any]) -> None:
        if not self.client.collection_exists(self.state_collection):
            self.client.create_collection(
                self.state_collection, vectors_config=qm.VectorParams(size=1, distance=qm.Distance.DOT)
            )
        self.client.upsert(self.state_collection, points=[qm.PointStruct(id=1, vector=[1.0], payload=state)])

    def is_current(self, fingerprint: str) -> bool:
        state = self._read_state()
        return bool(
            state
            and state.get("fingerprint") == fingerprint
            and state.get("model") == self.embedder.model_name
            and state.get("schema") == INDEX_SCHEMA
            and tuple(state.get("sections") or ()) == self.sections
            and state.get("complete") is True
            and self.client.collection_exists(self.collection)
        )

    # -- build -----------------------------------------------------------------------------
    def build(self, snapshot: CorpusSnapshot, on_progress: Callable[[int, int], None] | None = None) -> None:
        """(Re)builds the collection for the snapshot. Safe to call repeatedly; skips if current."""
        with self._lock:
            if self.is_current(snapshot.fingerprint):
                self.ready = True
                self.status_detail = "index current"
                return
            self.ready = False
            self.status_detail = "building"
            t0 = time.perf_counter()
            passages = [
                p
                for d in (snapshot.docs[i] for i in snapshot.doc_ids)
                for p in d.passages
                if p.section in self.sections and (len(p.text) >= _MIN_PASSAGE_CHARS or p.section != "DESCRIPTION")
            ]
            dim = self.embedder.dim
            if self.client.collection_exists(self.collection):
                self.client.delete_collection(self.collection)
            self.client.create_collection(
                self.collection, vectors_config=qm.VectorParams(size=dim, distance=qm.Distance.COSINE)
            )
            for field_name, schema in (
                ("doc_id", qm.PayloadSchemaType.KEYWORD),
                ("class_prefixes", qm.PayloadSchemaType.KEYWORD),
                ("country", qm.PayloadSchemaType.KEYWORD),
                ("verification_status", qm.PayloadSchemaType.KEYWORD),
                ("publication_date", qm.PayloadSchemaType.INTEGER),
            ):
                try:
                    self.client.create_payload_index(self.collection, field_name, schema)
                except Exception:  # noqa: BLE001 - embedded Qdrant has no payload indexes; server mode creates them
                    logger.debug("payload index not created", extra={"field": field_name})
            self._write_state(
                {
                    "fingerprint": snapshot.fingerprint,
                    "model": self.embedder.model_name,
                    "schema": INDEX_SCHEMA,
                    "sections": list(self.sections),
                    "complete": False,
                }
            )
            batch = 256
            total = len(passages)
            for start in range(0, total, batch):
                chunk = passages[start : start + batch]
                vectors = self.embedder.embed_passages([p.text[:_MAX_PASSAGE_CHARS] for p in chunk])
                points = []
                for p, vec in zip(chunk, vectors, strict=True):
                    d = snapshot.docs[p.doc_id]
                    points.append(
                        qm.PointStruct(
                            id=str(uuid.uuid5(_NS, p.id)),
                            vector=vec,
                            payload={
                                "doc_id": p.doc_id,
                                "passage_id": p.id,
                                "section": p.section,
                                "class_prefixes": sorted(d.class_prefixes),
                                "country": d.country,
                                "publication_date": _date_int(d.effective_date),
                                "family_id": d.family_id,
                                "verification_status": d.verification_status,
                            },
                        )
                    )
                self.client.upsert(self.collection, points=points)
                self.progress = (min(start + batch, total), total)
                if on_progress:
                    on_progress(*self.progress)
            self._write_state(
                {
                    "fingerprint": snapshot.fingerprint,
                    "model": self.embedder.model_name,
                    "schema": INDEX_SCHEMA,
                    "sections": list(self.sections),
                    "complete": True,
                }
            )
            self.ready = True
            self.status_detail = f"built {total} passages in {time.perf_counter() - t0:.1f}s"
            logger.info("dense index built", extra={"passages": total, "seconds": round(time.perf_counter() - t0, 1)})

    # -- query -----------------------------------------------------------------------------
    def _qdrant_filter(self, filters: SearchFilters | None, doc_ids: list[str] | None) -> qm.Filter | None:
        must: list[qm.Condition] = []
        if doc_ids is not None:
            must.append(qm.FieldCondition(key="doc_id", match=qm.MatchAny(any=doc_ids)))
        if filters:
            if filters.classification_prefixes:
                must.append(
                    qm.FieldCondition(key="class_prefixes", match=qm.MatchAny(any=filters.classification_prefixes))
                )
            if filters.jurisdictions:
                must.append(qm.FieldCondition(key="country", match=qm.MatchAny(any=filters.jurisdictions)))
            rng: dict[str, int] = {}
            if filters.published_from:
                rng["gte"] = _date_int(filters.published_from) or 0
            if filters.published_to:
                rng["lte"] = _date_int(filters.published_to) or 0
            if filters.prior_art_cutoff:
                rng["lt"] = _date_int(filters.prior_art_cutoff) or 0
            if rng:
                must.append(qm.FieldCondition(key="publication_date", range=qm.Range(**rng)))
        return qm.Filter(must=must) if must else None

    def search_passages(
        self,
        query: str,
        snapshot: CorpusSnapshot,
        limit: int,
        filters: SearchFilters | None = None,
        doc_ids: list[str] | None = None,
        query_vector: list[float] | None = None,
    ) -> list[DenseHit]:
        if not self.ready:
            raise RuntimeError("dense index not ready")
        vec = query_vector or self.embedder.embed_query(query)
        with self._query_lock:
            res = self.client.query_points(
                self.collection,
                query=vec,
                query_filter=self._qdrant_filter(filters, doc_ids),
                limit=limit,
                with_payload=["doc_id", "passage_id"],
            ).points
        hits: list[DenseHit] = []
        for pt in res:
            payload = pt.payload or {}
            doc_id = str(payload.get("doc_id"))
            doc = snapshot.docs.get(doc_id)
            if doc is None or not passes_filters(doc, filters):
                continue  # stale point or filter mismatch: the shared predicate is authoritative
            hits.append(DenseHit(doc_id=doc_id, passage_id=str(payload.get("passage_id")), score=float(pt.score)))
        hits.sort(key=lambda h: (-h.score, h.passage_id))
        return hits

    def search_documents(
        self,
        query: str,
        snapshot: CorpusSnapshot,
        k: int,
        filters: SearchFilters | None,
        query_vector: list[float] | None = None,
    ) -> list[tuple[str, float, str]]:
        """Max-passage aggregation: returns (doc_id, best_score, best_passage_id) ordered deterministically."""
        hits = self.search_passages(query, snapshot, limit=k * 6, filters=filters, query_vector=query_vector)
        best: dict[str, DenseHit] = {}
        for h in hits:
            if h.doc_id not in best or h.score > best[h.doc_id].score:
                best[h.doc_id] = h
        ranked = sorted(best.values(), key=lambda h: (-h.score, h.doc_id))[:k]
        return [(h.doc_id, round(h.score, 6), h.passage_id) for h in ranked]


def make_qdrant_client(url: str | None, path: str, api_key: str | None) -> QdrantClient:
    if url:
        return QdrantClient(url=url, api_key=api_key, timeout=10)
    return QdrantClient(path=path)
