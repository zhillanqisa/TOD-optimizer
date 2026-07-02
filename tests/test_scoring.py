"""Tests for the TOD Readiness scoring (ITDP MIX-aligned).

The scorer is a pure function over the land-use breakdown that
``main.landuse_breakdown`` already produces, so it can be tested without a
server or any spatial data.
"""

import scoring


def make_breakdown(commercial=0.0, residential=0.0, green=0.0, available=True):
    """Build a land-use breakdown dict shaped like main.landuse_breakdown()."""
    covered = commercial + residential + green
    other = round(max(0.0, 100.0 - covered), 2)
    return {
        "available": available,
        "buffer_area_km2": 2.0,
        "stats": [
            {"category": "commercial", "area_km2": 0.0, "percent": commercial},
            {"category": "residential", "area_km2": 0.0, "percent": residential},
            {"category": "green", "area_km2": 0.0, "percent": green},
        ],
        "other_percent": other,
    }


def test_balanced_catchment_scores_high_grade_a():
    result = scoring.tod_score(make_breakdown(commercial=30, residential=30, green=15))
    assert result["available"] is True
    assert result["score"] >= 85
    assert result["grade"] == "A"


def test_residential_single_use_scores_low_and_flags_retail():
    result = scoring.tod_score(make_breakdown(commercial=4, residential=78, green=8))
    assert result["score"] < 55
    assert result["grade"] in ("D", "F")
    assert any(
        "retail" in r.lower() or "commercial" in r.lower()
        for r in result["recommendations"]
    )


def test_commercial_single_use_flags_housing():
    result = scoring.tod_score(make_breakdown(commercial=70, residential=5, green=5))
    assert any(
        "housing" in r.lower() or "residential" in r.lower()
        for r in result["recommendations"]
    )


def test_mostly_undeveloped_scores_low_and_flags_infill():
    result = scoring.tod_score(make_breakdown(commercial=5, residential=10, green=5))
    assert result["grade"] == "F"
    assert any("infill" in r.lower() for r in result["recommendations"])


def test_excess_green_flags_underutilization():
    result = scoring.tod_score(make_breakdown(commercial=25, residential=25, green=40))
    assert any("under-utilized" in r.lower() for r in result["recommendations"])


def test_low_green_flags_park_deficit():
    result = scoring.tod_score(make_breakdown(commercial=30, residential=30, green=3))
    assert any("park" in r.lower() for r in result["recommendations"])


def test_moderate_catchment_grade_c():
    result = scoring.tod_score(make_breakdown(commercial=20, residential=20, green=10))
    assert result["grade"] == "C"


def test_no_dataset_returns_unavailable():
    result = scoring.tod_score(make_breakdown(available=False))
    assert result["available"] is False
    assert result["score"] is None
    assert result["grade"] is None


def test_no_overlap_returns_unavailable():
    result = scoring.tod_score(make_breakdown(commercial=0, residential=0, green=0))
    assert result["available"] is False
    assert result["score"] is None


def test_components_have_weights_and_values():
    result = scoring.tod_score(make_breakdown(commercial=30, residential=30, green=15))
    comps = {c["key"]: c for c in result["components"]}
    assert comps["mixed_use"]["weight"] == 50
    assert comps["developed"]["weight"] == 30
    assert comps["green"]["weight"] == 20
    for c in result["components"]:
        assert 0 <= c["value"] <= 100


def test_high_score_recommends_maintaining_mix():
    result = scoring.tod_score(make_breakdown(commercial=30, residential=30, green=15))
    assert any("maintain" in r.lower() for r in result["recommendations"])
