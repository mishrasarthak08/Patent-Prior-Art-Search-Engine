"""
Deterministic Reciprocal Rank Fusion and family collapsing.

RRF(d) = sum over ranked lists L of 1 / (k + rank_L(d)), rank starting at 1.

Correctness properties enforced here (each covered by a regression test):

* Each input list is de-duplicated (first occurrence wins) before fusion, so a document that a
  single retriever returns twice cannot inflate its own score.
* Input lists are keyed by name and processed in sorted-name order; the result never depends on
  which asynchronous retrieval finished first.
* Ties are broken by doc_id, so the output order is a pure function of the inputs.
* The raw RRF score is reported unnormalised. It is a rank-aggregation score, not a probability.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field


@dataclass
class FusedCandidate:
    doc_id: str
    rrf_score: float
    contributions: dict[str, int] = field(default_factory=dict)  # list name -> 1-based rank


def reciprocal_rank_fusion(ranked_lists: Mapping[str, Sequence[str]], k: int = 60) -> list[FusedCandidate]:
    scores: dict[str, float] = {}
    contributions: dict[str, dict[str, int]] = {}
    for name in sorted(ranked_lists):
        seen: set[str] = set()
        rank = 0
        for doc_id in ranked_lists[name]:
            if doc_id in seen:
                continue
            seen.add(doc_id)
            rank += 1
            scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)
            contributions.setdefault(doc_id, {})[name] = rank
    fused = [FusedCandidate(d, round(s, 8), contributions[d]) for d, s in scores.items()]
    fused.sort(key=lambda c: (-c.rrf_score, c.doc_id))
    return fused


def collapse_families(
    candidates: Sequence[FusedCandidate], family_of: Mapping[str, str]
) -> tuple[list[FusedCandidate], dict[str, list[str]]]:
    """Keeps the best-ranked member of each family; returns (kept, representative -> collapsed members)."""
    kept: list[FusedCandidate] = []
    rep_for_family: dict[str, str] = {}
    collapsed: dict[str, list[str]] = {}
    for c in candidates:
        fam = family_of.get(c.doc_id, f"DOC:{c.doc_id}")
        if fam in rep_for_family:
            collapsed.setdefault(rep_for_family[fam], []).append(c.doc_id)
            continue
        rep_for_family[fam] = c.doc_id
        kept.append(c)
    return kept, collapsed
