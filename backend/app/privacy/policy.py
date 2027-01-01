"""
Request-scoped privacy policy and the single gate every external AI call passes through.

Two guarantees are kept separate because they are different promises:

* **No external AI processing** (``allow_external_ai=False``): claim text, limitations and
  derived queries are never sent to a third-party AI provider. Retrieval uses the local BM25
  index, the local embedding model and the local cross-encoder only. Triggered by the
  ``X-Confidential-Mode: true`` header, by a confidential matter, or by
  ``EXTERNAL_AI_POLICY=deny``.
* **Ephemeral execution** (``persist=False``): the search, its decomposition, results and
  evidence are not written to the database, and nothing derived from the claim is cached. Only
  an audit event with a SHA-256 of the claim is recorded. Triggered by ``"ephemeral": true`` in
  the search request.

The policy object is passed explicitly through the pipeline (no global state), and
``ExternalAIGate.check`` raises ``ExternalAIBlocked`` before any network I/O when the policy
forbids the call.
"""

from __future__ import annotations

import hashlib
import threading
from dataclasses import dataclass, field


class ExternalAIBlocked(RuntimeError):
    """Raised when a code path attempts an external AI call that the request policy forbids."""


@dataclass(frozen=True)
class PrivacyPolicy:
    allow_external_ai: bool
    persist: bool
    reasons: tuple[str, ...] = field(default_factory=tuple)
    # Per-request record of external calls that passed the gate (provider -> count).
    external_calls: dict[str, int] = field(default_factory=dict, compare=False, hash=False)

    @property
    def external_call_count(self) -> int:
        return sum(self.external_calls.values())

    @property
    def confidential(self) -> bool:
        return not self.allow_external_ai

    def describe(self) -> dict:
        return {
            "external_ai_processing": "allowed" if self.allow_external_ai else "blocked",
            "persistence": "stored" if self.persist else "ephemeral (not stored)",
            "reasons": list(self.reasons),
        }


def resolve_policy(
    *, platform_policy: str, header_confidential: bool, matter_confidential: bool, ephemeral: bool
) -> PrivacyPolicy:
    reasons: list[str] = []
    allow = True
    if platform_policy == "deny":
        allow = False
        reasons.append("platform policy denies external AI")
    if header_confidential:
        allow = False
        reasons.append("confidential mode requested")
    if matter_confidential:
        allow = False
        reasons.append("matter is marked confidential")
    if ephemeral:
        reasons.append("ephemeral execution requested")
    return PrivacyPolicy(allow_external_ai=allow, persist=not ephemeral, reasons=tuple(reasons))


class ExternalAIGate:
    """Counts attempted and blocked external calls per provider (used by tests and /health details)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.attempts: dict[str, int] = {}
        self.blocked: dict[str, int] = {}

    def check(self, policy: PrivacyPolicy, provider: str) -> None:
        with self._lock:
            if not policy.allow_external_ai:
                self.blocked[provider] = self.blocked.get(provider, 0) + 1
                raise ExternalAIBlocked(f"external AI provider '{provider}' blocked by request privacy policy")
            self.attempts[provider] = self.attempts.get(provider, 0) + 1
            policy.external_calls[provider] = policy.external_calls.get(provider, 0) + 1

    def reset(self) -> None:
        with self._lock:
            self.attempts.clear()
            self.blocked.clear()


def claim_digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
