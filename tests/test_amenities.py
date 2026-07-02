"""Tests for amenity (POI) classification.

The classification logic is a pure function over Overpass elements, so it is
tested with no network access. The HTTP fetch wrapper is a thin IO layer
verified separately/manually.
"""

import amenities


def node(tags, lat=-6.9, lon=107.6, id=1):
    return {"type": "node", "id": id, "lat": lat, "lon": lon, "tags": tags}


def way(tags, lat=-6.9, lon=107.6, id=1):
    return {"type": "way", "id": id, "center": {"lat": lat, "lon": lon}, "tags": tags}


def cat(result, key):
    return next(c for c in result["categories"] if c["key"] == key)


def test_counts_schools_and_marks_present():
    result = amenities.classify_amenities([
        node({"amenity": "school", "name": "SDN 1"}),
        node({"amenity": "kindergarten", "name": "TK Ceria"}),
    ])
    school = cat(result, "school")
    assert school["count"] == 2
    assert school["present"] is True
    assert result["needs_met"] == 1
    assert result["needs_total"] == 4


def test_mixed_categories_meet_all_needs():
    result = amenities.classify_amenities([
        node({"amenity": "school"}),
        node({"amenity": "hospital"}),
        node({"shop": "supermarket"}),
        node({"leisure": "park"}),
    ])
    assert cat(result, "school")["count"] == 1
    assert cat(result, "healthcare")["count"] == 1
    assert cat(result, "food")["count"] == 1
    assert cat(result, "park")["count"] == 1
    assert result["needs_met"] == 4


def test_empty_input_yields_zero_counts():
    result = amenities.classify_amenities([])
    assert result["needs_met"] == 0
    assert all(c["count"] == 0 and c["present"] is False for c in result["categories"])
    assert result["points"] == []


def test_marketplace_counts_as_fresh_food():
    result = amenities.classify_amenities([node({"amenity": "marketplace"})])
    assert cat(result, "food")["count"] == 1


def test_unknown_tags_are_ignored():
    result = amenities.classify_amenities([
        node({"amenity": "bench"}),
        node({"highway": "bus_stop"}),
    ])
    assert result["needs_met"] == 0
    assert result["points"] == []


def test_extracts_node_coordinates_and_name():
    result = amenities.classify_amenities([
        node({"amenity": "pharmacy", "name": "Apotek Sehat"}, lat=-6.91, lon=107.61),
    ])
    pt = result["points"][0]
    assert pt["lat"] == -6.91
    assert pt["lng"] == 107.61
    assert pt["category"] == "healthcare"
    assert pt["name"] == "Apotek Sehat"


def test_extracts_way_center_coordinates():
    result = amenities.classify_amenities([
        way({"amenity": "clinic"}, lat=-6.92, lon=107.62),
    ])
    pt = result["points"][0]
    assert pt["lat"] == -6.92
    assert pt["lng"] == 107.62
    assert pt["category"] == "healthcare"


def test_element_without_coordinates_is_skipped_from_points():
    # A way returned without a center cannot be mapped; it still counts but
    # produces no pin.
    result = amenities.classify_amenities([
        {"type": "way", "id": 9, "tags": {"leisure": "park"}},
    ])
    assert cat(result, "park")["count"] == 1
    assert result["points"] == []


def test_build_query_contains_radius_location_and_tags():
    q = amenities.build_overpass_query(-6.9175, 107.6191, 800)
    assert "around:800" in q
    assert "-6.9175" in q and "107.6191" in q
    assert "school" in q
    assert "supermarket" in q
    assert "marketplace" in q
    assert "park" in q
    assert "out center" in q
