"""Amenity (POI) inventory for a transit catchment.

Queries OpenStreetMap via the Overpass API for the daily-needs amenities the
ITDP TOD Standard cares about under MIX "Access to Local Services" -- schools,
healthcare, fresh food, and parks -- then classifies them into those four
categories and reports counts, per-category presence, a "daily needs met"
tally, and point coordinates for mapping.

The classification (`classify_amenities`) is a pure function over Overpass
elements and is unit-tested without network access. The HTTP call
(`fetch_amenities`) is a thin wrapper that degrades gracefully when Overpass
is slow or unreachable.
"""

import json
import urllib.error
import urllib.parse
import urllib.request

# Default Overpass endpoint. Overridable for testing/alternate mirrors.
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
OVERPASS_TIMEOUT = 25  # seconds, sent to Overpass and used as the socket timeout

# Daily-needs categories (ITDP "Access to Local Services"). Each maps to a set
# of OSM tag values; an element belongs to the first category it matches, in
# this order. Tag keys here are also what the Overpass query is built from, so
# the query and the classifier never drift apart.
CATEGORIES = [
    {
        "key": "school",
        "label": "Schools",
        "tags": {"amenity": {"school", "kindergarten", "college", "university"}},
    },
    {
        "key": "healthcare",
        "label": "Healthcare",
        "tags": {"amenity": {"clinic", "hospital", "doctors", "pharmacy"}},
    },
    {
        "key": "food",
        "label": "Fresh food",
        "tags": {
            "shop": {"supermarket", "greengrocer", "convenience"},
            "amenity": {"marketplace"},
        },
    },
    {
        "key": "park",
        "label": "Parks",
        "tags": {"leisure": {"park", "garden"}},
    },
]


def _category_for(tags):
    """Return the category key for an element's tags, or None if unmatched."""
    for category in CATEGORIES:
        for tag_key, values in category["tags"].items():
            if tags.get(tag_key) in values:
                return category["key"]
    return None


def _coords(element):
    """Extract (lat, lng) from a node (top-level) or way/relation (center)."""
    if "lat" in element and "lon" in element:
        return element["lat"], element["lon"]
    center = element.get("center")
    if center and "lat" in center and "lon" in center:
        return center["lat"], center["lon"]
    return None


def classify_amenities(elements):
    """Group Overpass elements into the daily-needs categories.

    Returns counts and presence per category, how many of the categories are
    present (`needs_met` out of `needs_total`), and mappable `points`.
    """
    counts = {c["key"]: 0 for c in CATEGORIES}
    points = []

    for element in elements:
        tags = element.get("tags") or {}
        key = _category_for(tags)
        if key is None:
            continue
        counts[key] += 1
        coords = _coords(element)
        if coords is not None:
            points.append({
                "lat": coords[0],
                "lng": coords[1],
                "category": key,
                "name": tags.get("name"),
            })

    categories = [
        {
            "key": c["key"],
            "label": c["label"],
            "count": counts[c["key"]],
            "present": counts[c["key"]] > 0,
        }
        for c in CATEGORIES
    ]

    return {
        "categories": categories,
        "needs_met": sum(1 for c in categories if c["present"]),
        "needs_total": len(CATEGORIES),
        "points": points,
    }


def build_overpass_query(lat, lng, radius):
    """Build an Overpass QL query for daily-needs amenities within `radius` m."""
    around = f"around:{radius:g},{lat},{lng}"
    clauses = []
    for category in CATEGORIES:
        for tag_key, values in category["tags"].items():
            regex = "|".join(sorted(values))
            # Match both points (node) and areas (way) for each tag filter.
            clauses.append(f'  node["{tag_key}"~"^({regex})$"]({around});')
            clauses.append(f'  way["{tag_key}"~"^({regex})$"]({around});')
    body = "\n".join(clauses)
    return f"[out:json][timeout:{OVERPASS_TIMEOUT}];\n(\n{body}\n);\nout center tags;"


def _unavailable(error):
    return {
        "available": False,
        "error": error,
        "categories": [
            {"key": c["key"], "label": c["label"], "count": 0, "present": False}
            for c in CATEGORIES
        ],
        "needs_met": 0,
        "needs_total": len(CATEGORIES),
        "points": [],
    }


def fetch_amenities(lat, lng, radius):
    """Query Overpass and classify the result.

    Degrades gracefully: on any network/parse error returns an unavailable
    result with a human-readable `error` instead of raising.
    """
    query = build_overpass_query(lat, lng, radius)
    try:
        request = urllib.request.Request(
            OVERPASS_URL,
            data=urllib.parse.urlencode({"data": query}).encode("utf-8"),
            headers={"User-Agent": "TOD-Optimizer/1.0"},
        )
        with urllib.request.urlopen(request, timeout=OVERPASS_TIMEOUT) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        return _unavailable(
            "Could not reach OpenStreetMap (Overpass). Try again in a moment."
        )

    result = classify_amenities(payload.get("elements", []))
    result["available"] = True
    result["error"] = None
    return result
