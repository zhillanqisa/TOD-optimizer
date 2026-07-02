"""Tests for parsing geocoder (Nominatim) responses.

`parse_nominatim` is the pure part of the geocode proxy: it turns raw Nominatim
JSON into the {name, lat, lng} shape the frontend uses. The HTTP call itself is
a thin wrapper verified live.
"""

import geocode


def test_parses_results_into_name_lat_lng():
    raw = [
        {"display_name": "Bandung, Jawa Barat, Indonesia", "lat": "-6.9", "lon": "107.6"},
        {"display_name": "Surabaya, Jawa Timur", "lat": "-7.25", "lon": "112.75"},
    ]
    out = geocode.parse_nominatim(raw)
    assert out == [
        {"name": "Bandung, Jawa Barat, Indonesia", "lat": -6.9, "lng": 107.6},
        {"name": "Surabaya, Jawa Timur", "lat": -7.25, "lng": 112.75},
    ]


def test_skips_entries_without_coordinates():
    raw = [
        {"display_name": "No coords here"},
        {"display_name": "Has coords", "lat": "-7.0", "lon": "110.0"},
    ]
    out = geocode.parse_nominatim(raw)
    assert len(out) == 1
    assert out[0]["name"] == "Has coords"


def test_empty_input_returns_empty_list():
    assert geocode.parse_nominatim([]) == []
