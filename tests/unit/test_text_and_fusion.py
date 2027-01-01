from backend.app.retrieval.fusion import FusedCandidate, collapse_families, reciprocal_rank_fusion
from backend.app.retrieval.text import normalize, normalize_with_map, sentence_spans, tokenize


def test_tokenize_preserves_chemical_formulas_and_numbers():
    toks = tokenize("LiNi0.8Co0.1Mn0.1O2 cathode with Li7La3Zr2O12 and 3.5 wt% LiPF6")
    assert "lini0.8co0.1mn0.1o2" in toks
    assert "li7la3zr2o12" in toks
    assert "lipf6" in toks
    assert "3.5" in toks


def test_tokenize_expands_hyphenated_compounds_and_stems_plurals():
    toks = tokenize("silicon-carbon composites")
    assert "silicon-carbon" in toks and "silicon" in toks and "carbon" in toks
    assert "composite" in toks


def test_normalize_with_map_points_back_into_source():
    src = "Lithium\u2013ion  cell\u00a0(“NMC”)"
    norm, idx = normalize_with_map(src)
    assert norm == normalize(src)
    assert len(idx) == len(norm)
    for i, ch in enumerate(norm):
        if ch.isalnum():
            assert src[idx[i]].lower() == ch


def test_sentence_spans_do_not_split_decimals_or_abbreviations():
    text = "The ratio is 3.5 wt. % in Fig. 2. The second sentence follows."
    spans = sentence_spans(text)
    assert len(spans) == 2
    assert text[spans[0][0] : spans[0][1]].endswith("Fig. 2.")


def test_rrf_is_deterministic_and_counts_each_list_once():
    lists = {"b": ["x", "y", "x"], "a": ["y", "z"]}
    fused = reciprocal_rank_fusion(lists, k=60)
    again = reciprocal_rank_fusion(dict(reversed(list(lists.items()))), k=60)
    assert [c.doc_id for c in fused] == [c.doc_id for c in again]
    by = {c.doc_id: c for c in fused}
    # duplicates inside one list do not add score: x appears once in list b at rank 1
    assert by["x"].contributions == {"b": 1}
    assert abs(by["y"].rrf_score - (1 / 61 + 1 / 62)) < 1e-8
    assert fused[0].doc_id == "y"


def test_rrf_ties_break_on_doc_id():
    fused = reciprocal_rank_fusion({"l1": ["b"], "l2": ["a"]})
    assert [c.doc_id for c in fused] == ["a", "b"]


def test_family_collapse_keeps_best_ranked_member():
    cands = [FusedCandidate("EP2", 0.3), FusedCandidate("EP1", 0.2), FusedCandidate("EP3", 0.1)]
    kept, collapsed = collapse_families(cands, {"EP1": "F", "EP2": "F", "EP3": "G"})
    assert [c.doc_id for c in kept] == ["EP2", "EP3"]
    assert collapsed == {"EP2": ["EP1"]}
