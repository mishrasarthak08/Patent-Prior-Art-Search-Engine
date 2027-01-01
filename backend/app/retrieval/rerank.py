"""
Second-stage reranking.

The claim is scored limitation by limitation: for each candidate and each limitation, the
candidate's best passage for that limitation (chosen by the evidence localiser's lexical
coverage) is paired with the limitation text and scored by a cross-encoder. The candidate score
is the mean over limitations of the sigmoid of the cross-encoder logit. This keeps every
cross-encoder input within the model's 512-token window and rewards candidates that cover *all*
limitations rather than one passage that matches the whole claim loosely.

Providers:
* ``local``  - fastembed ONNX cross-encoder (default Xenova/ms-marco-MiniLM-L-6-v2), in-process.
* ``cohere`` - Cohere Rerank via ``ExternalAIGate`` (blocked for confidential requests).
* ``none``   - stage reported as SKIPPED; fused order is kept.

Scores are uncalibrated ranking signals.
"""

from __future__ import annotations

import math
import threading
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from backend.app.evidence.analyzer import best_window
from backend.app.privacy.policy import PrivacyPolicy
from backend.app.providers.external import CohereRerankClient
from backend.app.retrieval.corpus_index import CorpusSnapshot, DocRecord, PassageRef
from backend.app.retrieval.models import ClaimElement
from backend.app.retrieval.text import content_terms


def best_passage_for(element: ClaimElement, doc: DocRecord, snapshot: CorpusSnapshot) -> PassageRef | None:
    terms = content_terms(element.text)
    if not doc.passages:
        return None
    best: tuple[float, int, PassageRef] | None = None
    for p in doc.passages:
        toks = set(snapshot.passage_tokens(p.id))
        w = sum(snapshot.idf(t) for t in terms if t in toks)
        key = (w, -p.seq, p)
        if best is None or key[:2] > best[:2]:
            best = key
    return best[2] if best else None


# Cross-encoder cost grows with sequence length; each pair is (limitation, title + best window).
MAX_PAIR_CHARS = 700


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x))


class LocalCrossEncoder:
    provider = "local-cross-encoder"

    def __init__(self, model_name: str, cache_dir: str) -> None:
        self.model_name = model_name
        self.cache_dir = cache_dir
        self._model: Any = None
        self._lock = threading.Lock()

    def _get(self) -> Any:
        with self._lock:
            if self._model is None:
                from fastembed.rerank.cross_encoder import TextCrossEncoder

                self._model = TextCrossEncoder(self.model_name, cache_dir=self.cache_dir)
            return self._model

    def score_pairs(self, pairs: Sequence[tuple[str, str]]) -> list[float]:
        model = self._get()
        out: list[float] = []
        # rerank_pairs keeps the input order
        for s in model.rerank_pairs(list(pairs), batch_size=16):
            out.append(float(s))
        return out


@dataclass
class RerankOutcome:
    scores: dict[str, float]  # doc_id -> candidate score
    element_scores: dict[str, dict[str, float]]  # doc_id -> element_id -> score


def rerank_candidates(
    *,
    elements: Sequence[ClaimElement],
    doc_ids: Sequence[str],
    snapshot: CorpusSnapshot,
    policy: PrivacyPolicy,
    local: LocalCrossEncoder | None,
    cohere: CohereRerankClient | None,
    provider: str,
) -> RerankOutcome:
    pairs: list[tuple[str, str]] = []
    index: list[tuple[str, str]] = []
    for doc_id in doc_ids:
        doc = snapshot.docs[doc_id]
        for el in elements:
            p = best_passage_for(el, doc, snapshot)
            if p is not None:
                s, e = best_window(p, content_terms(el.text), snapshot)
                body = p.text[s:e]
            else:
                body = (doc.abstract or "")[:MAX_PAIR_CHARS]
            text = f"{doc.title}. {body}"[:MAX_PAIR_CHARS]
            pairs.append((el.text, text))
            index.append((doc_id, el.element_id))
    if provider == "cohere":
        if cohere is None:
            raise RuntimeError("Cohere reranker not configured")
        raw: list[float] = []
        for el in elements:  # one request per limitation, documents in doc order
            docs_text = [pairs[i][1] for i, (_, eid) in enumerate(index) if eid == el.element_id]
            raw.extend(cohere.rerank(policy, el.text, docs_text))
        # reorder raw (grouped by element) back to (doc, element) order
        per_el: dict[str, list[float]] = {el.element_id: [] for el in elements}
        pos = 0
        for el in elements:
            n = len(doc_ids)
            per_el[el.element_id] = raw[pos : pos + n]
            pos += n
        probs = [per_el[eid][doc_ids.index(did)] for did, eid in index]
    else:
        if local is None:
            raise RuntimeError("local cross-encoder not configured")
        probs = [_sigmoid(s) for s in local.score_pairs(pairs)]
    element_scores: dict[str, dict[str, float]] = {}
    for (doc_id, eid), prob in zip(index, probs, strict=True):
        element_scores.setdefault(doc_id, {})[eid] = round(prob, 6)
    scores = {d: round(sum(v.values()) / max(len(v), 1), 6) for d, v in element_scores.items()}
    return RerankOutcome(scores=scores, element_scores=element_scores)
