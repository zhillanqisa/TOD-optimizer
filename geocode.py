"""Place search for the region picker, via OpenStreetMap Nominatim.

Lets a planner type any place in Java (city, regency, landmark) and get
coordinates to fly the map to. Scoped to Indonesia and the Java bounding box so
results stay relevant. `parse_nominatim` is pure and unit-tested; `search` is
the thin HTTP wrapper that degrades gracefully when the geocoder is unreachable.
"""

import json
import urllib.error
import urllib.parse
import urllib.request

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
# Java bounding box as Nominatim viewbox: lon_min, lat_max, lon_max, lat_min.
JAVA_VIEWBOX = "105.0,-5.85,114.7,-8.85"
# Nominatim's usage policy requires a descriptive User-Agent.
USER_AGENT = "TOD-Optimizer/1.0 (educational TOD planning tool)"


def parse_nominatim(results):
    """Turn raw Nominatim entries into {name, lat, lng}, skipping coord-less ones."""
    parsed = []
    for r in results:
        if "lat" not in r or "lon" not in r:
            continue
        parsed.append({
            "name": r.get("display_name"),
            "lat": float(r["lat"]),
            "lng": float(r["lon"]),
        })
    return parsed


def search(query, limit=5):
    """Geocode `query` within Java. Returns {available, error, results}."""
    params = urllib.parse.urlencode({
        "q": query,
        "format": "jsonv2",
        "countrycodes": "id",
        "viewbox": JAVA_VIEWBOX,
        "bounded": 1,
        "limit": limit,
    })
    request = urllib.request.Request(
        f"{NOMINATIM_URL}?{params}", headers={"User-Agent": USER_AGENT}
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as resp:
            raw = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return {
            "available": False,
            "error": "Could not reach the place search. Try again in a moment.",
            "results": [],
        }
    return {"available": True, "error": None, "results": parse_nominatim(raw)}
