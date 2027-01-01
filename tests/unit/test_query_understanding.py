import json

import httpx
import pytest

from backend.app.privacy.policy import ExternalAIGate, PrivacyPolicy
from backend.app.providers.external import GeminiClient
from backend.app.retrieval.query_understanding import ClaimAnalyzer, rule_based_decompose

ALLOW = PrivacyPolicy(allow_external_ai=True, persist=True)
DENY = PrivacyPolicy(allow_external_ai=False, persist=True, reasons=("confidential mode requested",))

NMC = (
    "1. A lithium secondary battery comprising: a positive electrode including a lithium nickel manganese cobalt "
    "oxide having a nickel content of at least 80 mol%; a negative electrode comprising graphite; and an "
    "electrolyte solution comprising fluoroethylene carbonate in an amount of 1 to 5 wt%."
)


def _assert_offsets(claim):
    for el in claim.elements:
        assert el.offsets_verified
        assert claim.raw_claim[el.start_char : el.end_char] == el.text


def test_rule_based_decomposition_has_exact_offsets_and_no_connector_elements():
    c = rule_based_decompose(NMC)
    assert c.transition == "comprising"
    assert c.preamble and "lithium secondary battery" in c.preamble
    assert len(c.elements) == 3
    assert not any(el.text.strip().lower() in {"and", "wherein", "and an"} for el in c.elements)
    _assert_offsets(c)
    assert c.elements[0].element_type == "numeric"


def test_method_claim_steps_are_split():
    claim = (
        "A method of manufacturing an electrode, comprising: mixing an active material with a binder to form a slurry; "
        "coating the slurry onto a current collector; and drying the coated collector at 120 °C."
    )
    c = rule_based_decompose(claim)
    assert [e.element_type for e in c.elements] == ["method_step"] * 3 or len(c.elements) == 3
    _assert_offsets(c)


def test_wherein_clause_becomes_its_own_limitation():
    claim = "A separator comprising a porous substrate and a ceramic coating layer, wherein the coating layer has a thickness of 1 to 3 µm."
    c = rule_based_decompose(claim)
    assert any(e.text.startswith("wherein") or "thickness" in e.text for e in c.elements)
    _assert_offsets(c)


def _gemini(handler) -> tuple[GeminiClient, ExternalAIGate, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def wrapped(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    gate = ExternalAIGate()
    return GeminiClient("k", "m", gate, 5, transport=httpx.MockTransport(wrapped)), gate, seen


def _reply(obj) -> httpx.Response:
    return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps(obj)}]}}]})


def test_llm_decomposition_accepted_only_when_verbatim():
    lims = [
        "a positive electrode including a lithium nickel manganese cobalt oxide having a nickel content of at least 80 mol%",
        "a negative electrode comprising graphite",
        "an electrolyte solution comprising fluoroethylene carbonate in an amount of 1 to 5 wt%",
    ]
    client, _, seen = _gemini(lambda r: _reply({"preamble": "A lithium secondary battery", "limitations": lims}))
    claim, provider, note = ClaimAnalyzer(client).decompose(NMC, ALLOW)
    assert claim.method == "llm" and provider == "google-gemini" and note is None
    _assert_offsets(claim)
    assert seen[0].headers["x-goog-api-key"] == "k"
    assert "key=" not in str(seen[0].url)


def test_paraphrased_llm_output_is_rejected_and_falls_back():
    client, _, _ = _gemini(lambda r: _reply({"limitations": ["a cathode made of NMC with high nickel"]}))
    claim, provider, note = ClaimAnalyzer(client).decompose(NMC, ALLOW)
    assert claim.method == "rule_based" and provider == "rule_based"
    assert note and "verbatim" in note


def test_malformed_llm_output_falls_back():
    client, _, _ = _gemini(
        lambda r: httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": "not json"}]}}]})
    )
    claim, _, note = ClaimAnalyzer(client).decompose(NMC, ALLOW)
    assert claim.method == "rule_based" and note


def test_provider_http_error_falls_back_without_leaking_claim():
    client, _, _ = _gemini(lambda r: httpx.Response(500, text="boom"))
    claim, _, note = ClaimAnalyzer(client).decompose(NMC, ALLOW)
    assert claim.method == "rule_based"
    assert "lithium" not in (note or "")


def test_confidential_policy_makes_zero_requests():
    client, gate, seen = _gemini(lambda r: pytest.fail("network call attempted"))
    analyzer = ClaimAnalyzer(client)
    claim, provider, note = analyzer.decompose(NMC, DENY)
    assert provider == "rule_based" and "blocked" in (note or "")
    assert analyzer.hyde(claim.elements[0], DENY) is None
    assert seen == []
    assert gate.attempts == {}
