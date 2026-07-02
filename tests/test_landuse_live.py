"""Tests for live land-use tag classification.

`classify_landuse_tags` maps a feature's OSM tags to one of the three target
categories (commercial / residential / green) or None. It is pure, so it is
tested with no network access. The osmnx-backed `fetch_landuse` is a thin IO
layer verified by live integration runs.
"""

import landuse_live


def test_commercial_tags():
    assert landuse_live.classify_landuse_tags({"landuse": "commercial"}) == "commercial"
    assert landuse_live.classify_landuse_tags({"landuse": "retail"}) == "commercial"


def test_residential_tag():
    assert landuse_live.classify_landuse_tags({"landuse": "residential"}) == "residential"


def test_green_from_landuse_leisure_and_natural():
    assert landuse_live.classify_landuse_tags({"landuse": "forest"}) == "green"
    assert landuse_live.classify_landuse_tags({"landuse": "recreation_ground"}) == "green"
    assert landuse_live.classify_landuse_tags({"leisure": "park"}) == "green"
    assert landuse_live.classify_landuse_tags({"leisure": "garden"}) == "green"
    assert landuse_live.classify_landuse_tags({"natural": "wood"}) == "green"


def test_unmapped_tags_return_none():
    assert landuse_live.classify_landuse_tags({"landuse": "industrial"}) is None
    assert landuse_live.classify_landuse_tags({"natural": "water"}) is None
    assert landuse_live.classify_landuse_tags({"amenity": "school"}) is None
    assert landuse_live.classify_landuse_tags({}) is None


def test_category_priority_is_deterministic():
    # An odd feature carrying both a residential landuse and a park leisure tag
    # resolves to residential (checked before green), never ambiguous.
    tags = {"landuse": "residential", "leisure": "park"}
    assert landuse_live.classify_landuse_tags(tags) == "residential"


def test_target_categories_match_the_app():
    # The backend breakdown groups on these exact category names.
    assert landuse_live.TARGET_CATEGORIES == ["commercial", "residential", "green"]
