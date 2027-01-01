"""Real local models (no network once cached). Run with ``pytest -m models``; CI caches data/models.

These check behaviour the fakes in tests/unit cannot: that the embedder and cross-encoder load,
produce the expected shapes, and rank an on-topic passage above an off-topic one.
"""

from __future__ import annotations

import math

import pytest

from backend.app.retrieval.dense import LocalEmbedder
from backend.app.retrieval.rerank import LocalCrossEncoder

pytestmark = pytest.mark.models

CACHE = "data/models"
QUERY = "cathode active material comprising a lithium nickel cobalt manganese oxide with nickel content above 80 mol%"
ON_TOPIC = (
    "The positive electrode active material is a layered lithium nickel-rich NCM oxide containing 85 mol% nickel."
)
OFF_TOPIC = "The fuel injector nozzle has a plurality of spray holes arranged around the valve seat."


def _cos(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True)) / (
        math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b))
    )


def test_embedder_shape_and_ranking() -> None:
    emb = LocalEmbedder("BAAI/bge-small-en-v1.5", CACHE)
    q = emb.embed_query(QUERY)
    on, off = emb.embed_passages([ON_TOPIC, OFF_TOPIC])
    assert len(q) == emb.dim == 384
    assert _cos(q, on) > _cos(q, off) + 0.1


def test_cross_encoder_ranking() -> None:
    ce = LocalCrossEncoder("Xenova/ms-marco-MiniLM-L-6-v2", CACHE)
    on, off = ce.score_pairs([(QUERY, ON_TOPIC), (QUERY, OFF_TOPIC)])
    assert on > off
