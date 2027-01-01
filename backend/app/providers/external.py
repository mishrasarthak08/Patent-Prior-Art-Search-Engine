"""
Optional third-party AI providers. Every method calls ``ExternalAIGate.check`` *before* any
network I/O, so a request whose privacy policy forbids external processing cannot reach them.

These integrations are exercised in tests with an HTTP mock transport only. They have not been
verified against the live services in this repository's CI (no credentials are configured).
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any

import httpx

from backend.app.privacy.policy import ExternalAIGate, PrivacyPolicy

logger = logging.getLogger(__name__)


class ProviderError(RuntimeError):
    pass


class GeminiClient:
    provider = "google-gemini"
    endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    def __init__(
        self,
        api_key: str,
        model: str,
        gate: ExternalAIGate,
        timeout_s: float,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._key = api_key
        self._model = model
        self._gate = gate
        self._client = httpx.Client(timeout=timeout_s, transport=transport)

    def generate(self, policy: PrivacyPolicy, prompt: str, *, temperature: float = 0.0, json_mode: bool = False) -> str:
        self._gate.check(policy, self.provider)
        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": temperature},
        }
        if json_mode:
            body["generationConfig"]["responseMimeType"] = "application/json"
        try:
            resp = self._client.post(
                self.endpoint.format(model=self._model), headers={"x-goog-api-key": self._key}, json=body
            )
            resp.raise_for_status()
            data = resp.json()
            return data["candidates"][0]["content"]["parts"][0]["text"]
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            # Never include the request body (claim text) or the key in the error.
            raise ProviderError(f"{self.provider} request failed: {type(exc).__name__}") from None


DECOMPOSE_PROMPT = """Split the patent claim below into its preamble and its individual limitations.
Copy every limitation VERBATIM from the claim (exact characters, no paraphrase, no added words).
Return JSON: {"preamble": "...", "transition": "comprising", "limitations": ["...", "..."]}

Claim:
"""

HYDE_PROMPT = """Write two sentences, in the style of a patent description, that would disclose this
claim limitation. Return only the sentences.

Limitation: """


def parse_json_object(text: str) -> dict[str, Any]:
    cleaned = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.M).strip()
    obj = json.loads(cleaned)
    if not isinstance(obj, dict):
        raise ValueError("expected a JSON object")
    return obj


class CohereRerankClient:
    provider = "cohere-rerank"
    endpoint = "https://api.cohere.com/v2/rerank"

    def __init__(
        self,
        api_key: str,
        model: str,
        gate: ExternalAIGate,
        timeout_s: float,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._key = api_key
        self._model = model
        self._gate = gate
        self._client = httpx.Client(timeout=timeout_s, transport=transport)

    def rerank(self, policy: PrivacyPolicy, query: str, documents: list[str]) -> list[float]:
        self._gate.check(policy, self.provider)
        try:
            resp = self._client.post(
                self.endpoint,
                headers={"Authorization": f"Bearer {self._key}"},
                json={"model": self._model, "query": query, "documents": documents, "top_n": len(documents)},
            )
            resp.raise_for_status()
            scores = [0.0] * len(documents)
            for r in resp.json()["results"]:
                scores[int(r["index"])] = float(r["relevance_score"])
            return scores
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            raise ProviderError(f"{self.provider} request failed: {type(exc).__name__}") from None
