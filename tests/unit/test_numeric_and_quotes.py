from backend.app.evidence.numeric import check_numeric_constraints, extract_quantities
from backend.app.evidence.verify import verify_quote


def outcomes(lim, passage):
    return [c.outcome for c in check_numeric_constraints(lim, passage)]


def test_range_inside_claim_range_is_satisfied():
    assert outcomes("FEC in an amount of 1 to 5 wt%", "the electrolyte contains 2 wt% FEC") == ["SATISFIED"]


def test_value_outside_range_conflicts():
    assert outcomes("FEC in an amount of 1 to 5 wt%", "the electrolyte contains 8 wt% FEC") == ["CONFLICT"]


def test_partial_overlap_is_reported_as_overlap():
    assert outcomes("a thickness of 1 to 3 µm", "a coating 2 to 6 µm thick") == ["OVERLAPS"]


def test_lower_bound_and_unit_conversion():
    assert outcomes("a nickel content of at least 80 mol%", "nickel content of 85 mol%") == ["SATISFIED"]
    assert outcomes("a particle size of 1 to 3 µm", "particles of 2000 nm") == ["SATISFIED"]


def test_value_in_other_dimension_is_not_stated():
    assert outcomes("a thickness of 1 to 3 µm", "heated to 120 °C") == ["NOT_STATED"]


def test_ranges_with_spelled_units_are_ranges():
    q = extract_quantities("a lattice parameter of 3.40 to 3.70 Å and 5 weight percent binder")
    # values are stored in SI base units
    assert any(x.unit == "å" and abs(x.low - 3.40e-10) < 1e-15 and abs(x.high - 3.70e-10) < 1e-15 for x in q)


def test_quote_verification_exact_and_normalised():
    passage = "The cathode comprises LiNi0.8Co0.1Mn0.1O2 particles. A coating layer is formed."
    v = verify_quote("A coating layer is formed.", passage)
    assert v.verified and passage[v.char_start : v.char_end] == "A coating layer is formed."
    v2 = verify_quote("the  CATHODE comprises", passage)
    assert v2.verified and not v2.exact
    assert passage[v2.char_start : v2.char_end] == "The cathode comprises"


def test_fabricated_quote_is_not_verified():
    v = verify_quote("an anode of pure lithium metal", "The cathode comprises NMC.")
    assert not v.verified and v.char_start is None


def test_nearest_occurrence_to_claimed_offset():
    passage = "binder. Some text. binder."
    v = verify_quote("binder.", passage, claimed_start=19)
    assert v.verified and v.char_start == 19 and v.occurrences == 2
