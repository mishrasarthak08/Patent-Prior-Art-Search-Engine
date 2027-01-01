"""Pipeline behaviour on a small hand-built corpus: honest stage status, filters, evidence, rerank, iterative gaps."""

import time

import pytest

from backend.app.privacy.policy import ExternalAIGate, PrivacyPolicy
from backend.app.retrieval.corpus_index import CorpusSnapshot, DocRecord, PassageRef
from backend.app.retrieval.engine import RetrievalEngine
from backend.app.retrieval.iterative import run_iterative_search
from backend.app.retrieval.models import SearchFilters
from backend.app.retrieval.pipeline import SearchRequestSpec, run_standard_search
from tests.conftest import make_settings

POLICY = PrivacyPolicy(allow_external_ai=False, persist=False)


def doc(doc_id, title, passages, *, pub="2015-01-01", first=None, ipc=("H01M4/525",), family=None, cites=()):
    refs = [
        PassageRef(id=f"{doc_id}:{i}", doc_id=doc_id, seq=i, section=sec, number=num, text=text)
        for i, (sec, num, text) in enumerate(passages)
    ]
    return DocRecord(
        id=doc_id,
        publication_number=doc_id + "A1",
        title=title,
        country="EP",
        kind="A1",
        publication_date=pub,
        priority_date=None,
        classification_codes=list(ipc),
        family_id=family or f"DOC:{doc_id}",
        applicants=["Acme"],
        verification_status="AUTHENTIC",
        source_url="https://data.epo.org/x",
        abstract=refs[0].text,
        content_sha256="h",
        citation_ids=list(cites),
        passages=refs,
        first_publication_date=first,
    )


NMC = doc(
    "EP1",
    "High nickel cathode",
    [
        (
            "ABSTRACT",
            None,
            "A positive electrode includes a lithium nickel manganese cobalt oxide with a nickel content of 85 mol%.",
        ),
        (
            "CLAIM",
            "1",
            "A lithium secondary battery comprising a positive electrode of lithium nickel manganese cobalt oxide.",
        ),
        ("DESCRIPTION", "0012", "The electrolyte solution contains fluoroethylene carbonate in an amount of 8 wt%."),
    ],
    cites=("EP4",),
)
SEPARATOR = doc(
    "EP2",
    "Coated separator",
    [
        (
            "ABSTRACT",
            None,
            "A separator having a ceramic coating layer of alumina particles on a porous polyolefin substrate.",
        ),
        (
            "CLAIM",
            "1",
            "A separator comprising a porous polyolefin substrate and a ceramic coating layer comprising alumina.",
        ),
    ],
    ipc=("H01M50/449",),
)
WEAK = doc(
    "EP3",
    "Cell housing",
    [
        ("ABSTRACT", None, "A cylindrical cell housing in which a separator is wound together with the electrodes."),
        ("CLAIM", "1", "A cell housing comprising a can and a lid."),
    ],
    ipc=("H01M50/107",),
)
LATE_GRANT = doc(
    "EP4",
    "Graphite anode",
    [
        ("ABSTRACT", None, "A negative electrode comprising graphite particles and a binder."),
        ("CLAIM", "1", "A negative electrode comprising graphite."),
    ],
    pub="2021-06-01",
    first="2016-03-02",
    ipc=("H01M4/587",),
)
FAMILY_TWIN = doc(
    "EP5",
    "High nickel cathode (divisional)",
    [
        (
            "ABSTRACT",
            None,
            "A positive electrode includes a lithium nickel manganese cobalt oxide with a nickel content of 85 mol%.",
        ),
        ("CLAIM", "1", "A positive electrode of lithium nickel manganese cobalt oxide."),
    ],
    family="PRIO:EP:1",
    pub="2017-01-01",
)
NMC.family_id = "PRIO:EP:1"

CLAIM = (
    "A lithium secondary battery comprising: a positive electrode including a lithium nickel manganese cobalt oxide "
    "having a nickel content of at least 80 mol%; a separator having a ceramic coating layer; and an electrolyte "
    "solution comprising fluoroethylene carbonate in an amount of 1 to 5 wt%."
)


def make_engine(tmp_path, docs, **settings):
    s = make_settings(tmp_path, **settings)
    eng = RetrievalEngine(s, ExternalAIGate(), searchable_statuses=("AUTHENTIC",))
    eng.snapshot = CorpusSnapshot(docs, fingerprint="test")
    return eng


def spec(**kw):
    base = dict(claim=CLAIM, filters=SearchFilters(), policy=POLICY, top_k=10, deadline=time.monotonic() + 30)
    base.update(kw)
    return SearchRequestSpec(**base)


ALL = [NMC, SEPARATOR, WEAK, LATE_GRANT, FAMILY_TWIN]


def test_stage_status_is_honest_when_dense_and_rerank_disabled(tmp_path):
    out = run_standard_search(make_engine(tmp_path, ALL), spec())
    st = out.run.stages
    assert st["dense"].status == "SKIPPED" and st["rerank"].status == "SKIPPED"
    assert st["lexical"].status == "COMPLETED" and st["fusion"].status == "COMPLETED"
    assert out.execution_mode == "LEXICAL_ONLY"
    assert out.results[0].doc_id == "EP1"


def test_dense_pending_is_unavailable_and_degraded(tmp_path):
    out = run_standard_search(make_engine(tmp_path, ALL, EMBEDDING_PROVIDER="local"), spec())
    assert out.run.stages["dense"].status == "UNAVAILABLE"
    assert "dense" in out.degraded and out.execution_mode == "LEXICAL_ONLY"


def test_family_members_are_collapsed(tmp_path):
    out = run_standard_search(make_engine(tmp_path, ALL), spec())
    ids = [r.doc_id for r in out.results]
    assert "EP5" not in ids
    assert out.results[ids.index("EP1")].family_members_collapsed == ["EP5"]
    out2 = run_standard_search(make_engine(tmp_path, ALL), spec(filters=SearchFilters(deduplicate_families=False)))
    assert "EP5" in [r.doc_id for r in out2.results]


def test_prior_art_cutoff_uses_earliest_publication_and_is_strict(tmp_path):
    eng = make_engine(tmp_path, ALL)
    # EP4 was granted 2021 but first published 2016-03-02: it is prior art for a 2017 priority date.
    out = run_standard_search(
        eng,
        spec(
            claim="A negative electrode comprising graphite particles.",
            filters=SearchFilters(prior_art_cutoff="2017-01-01"),
        ),
    )
    assert "EP4" in [r.doc_id for r in out.results]
    out = run_standard_search(
        eng,
        spec(
            claim="A negative electrode comprising graphite particles.",
            filters=SearchFilters(prior_art_cutoff="2016-03-02"),
        ),
    )
    assert "EP4" not in [r.doc_id for r in out.results]


def test_classification_prefix_filter(tmp_path):
    out = run_standard_search(
        make_engine(tmp_path, ALL), spec(filters=SearchFilters(classification_prefixes=["H01M50"]))
    )
    assert {r.doc_id for r in out.results} <= {"EP2", "EP3"}


def test_evidence_quotes_are_verbatim_with_offsets_and_numeric_conflicts(tmp_path):
    eng = make_engine(tmp_path, ALL)
    out = run_standard_search(eng, spec())
    ev = {e.element_id: e for e in next(r for r in out.results if r.doc_id == "EP1").evidence}
    for e in ev.values():
        if e.support_level == "NO_MATCH":
            assert e.quote is None and e.passage_id is None
            continue
        p = eng.snapshot.passages[e.passage_id]
        assert e.quote_verified and p.text[e.char_start : e.char_end] == e.quote
        assert e.passage_label in ("Abstract", "Claim 1", "[0012]")
    assert ev["E1"].numeric_checks[0].outcome == "SATISFIED"
    fec = ev["E3"]
    assert fec.numeric_checks and fec.numeric_checks[0].outcome == "CONFLICT"
    assert fec.support_level == "CONFLICT"
    assert "not a determination" in fec.rationale


class FakeReranker:
    def __init__(self, prefer=None, fail=False):
        self.prefer, self.fail = prefer, fail

    def score_pairs(self, pairs):
        if self.fail:
            raise RuntimeError("model crashed")
        return [3.0 if self.prefer and self.prefer.lower() in text.lower() else -3.0 for _, text in pairs]


def test_rerank_failure_keeps_fused_order_and_is_reported(tmp_path):
    eng = make_engine(tmp_path, ALL, RERANKER_PROVIDER="local")
    base = [r.doc_id for r in run_standard_search(make_engine(tmp_path, ALL), spec()).results]
    eng.local_reranker = FakeReranker(fail=True)
    out = run_standard_search(eng, spec())
    assert out.run.stages["rerank"].status == "FAILED"
    assert [r.doc_id for r in out.results] == base
    assert out.execution_mode == "LEXICAL_ONLY" and "rerank" in out.degraded


def test_rerank_success_reorders(tmp_path):
    eng = make_engine(tmp_path, ALL, RERANKER_PROVIDER="local")
    eng.local_reranker = FakeReranker(prefer="Coated separator")
    out = run_standard_search(eng, spec())
    assert out.results[0].doc_id == "EP2"
    assert out.execution_mode == "LEXICAL_RERANKED"
    assert 0 <= out.results[0].scores["rerank"] <= 1


def test_expired_deadline_reports_timeouts_not_completion(tmp_path):
    out = run_standard_search(
        make_engine(tmp_path, ALL, EMBEDDING_PROVIDER="local"), spec(deadline=time.monotonic() - 1)
    )
    assert out.run.stages["evidence"].status == "TIMED_OUT"
    assert all(r.evidence_status == "NOT_ANALYZED" for r in out.results)


def test_iterative_gap_resolved_only_by_reanalysed_evidence(tmp_path):
    eng = make_engine(tmp_path, ALL)
    out, details = run_iterative_search(eng, spec(top_k=1))
    gaps = {g["element_id"]: g for g in details["gaps"]}
    sep = gaps["E2"]
    assert sep["is_gap"] and "EP2" in sep["follow_up_candidates"]
    assert sep["resolution"] == "RESOLVED" and sep["final_best_doc"] == "EP2"
    assert sep["final_best_level"] in ("PARTIAL_MATCH", "STRONG_MATCH")


def test_iterative_follow_up_hit_does_not_resolve_gap_without_evidence(tmp_path):
    eng = make_engine(tmp_path, [NMC, WEAK, FAMILY_TWIN])  # no real separator disclosure in the corpus
    out, details = run_iterative_search(eng, spec(top_k=1))
    sep = {g["element_id"]: g for g in details["gaps"]}["E2"]
    assert sep["is_gap"] and "EP3" in sep["follow_up_candidates"]  # retrieval found something...
    assert sep["resolution"] in ("UNRESOLVED", "IMPROVED_BUT_UNRESOLVED")  # ...but it is not evidence
    assert details["gap_summary"]["resolved"] == 0


def test_iterative_citation_expansion_respects_filters(tmp_path):
    eng = make_engine(tmp_path, ALL)
    _, details = run_iterative_search(eng, spec(top_k=1, filters=SearchFilters(prior_art_cutoff="2016-01-01")))
    assert "EP4" not in details["citation_candidates"]
    _, details = run_iterative_search(eng, spec(top_k=1, filters=SearchFilters(prior_art_cutoff="2017-01-01")))
    assert "EP4" in details["citation_candidates"]


@pytest.mark.parametrize(
    "bad",
    [
        {"published_from": "2020-01-01", "published_to": "2019-01-01"},
        {"prior_art_cutoff": "01/02/2020"},
        {"classification_prefixes": ["not a code!"]},
    ],
)
def test_invalid_filters_rejected(bad):
    with pytest.raises(ValueError):
        SearchFilters(**bad)
