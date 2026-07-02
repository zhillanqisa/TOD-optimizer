"""Live land-use for a transit catchment, sourced from OpenStreetMap.

Replaces the bundled synthetic Bandung grid so the TOD Optimizer works for any
location in Java (and beyond). Land-use polygons are fetched on demand via
osmnx (which robustly assembles ways and multipolygon relations into real
geometries), then classified into the three target categories the score is
built on: commercial, residential, green.

`classify_landuse_tags` is a pure function over a feature's OSM tags and is
unit-tested. `fetch_landuse` is the osmnx-backed IO layer; it returns a
GeoDataFrame ready to clip, or None on failure so the caller can fall back to
the bundled offline dataset.
"""

# Category names the backend breakdown groups on. Order is also the
# classification priority (commercial beats residential beats green).
TARGET_CATEGORIES = ["commercial", "residential", "green"]

# OSM tag values that define each category. Checked in TARGET_CATEGORIES order.
LANDUSE_TAG_MAP = {
    "commercial": {"landuse": {"commercial", "retail"}},
    "residential": {"landuse": {"residential"}},
    "green": {
        "landuse": {
            "forest", "grass", "meadow", "recreation_ground",
            "village_green", "greenfield", "grassland",
        },
        "leisure": {"park", "garden", "nature_reserve"},
        "natural": {"wood", "scrub", "grassland", "heath"},
    },
}

# Tags requested from OSM, derived from the map above so query and classifier
# never drift apart.
OSM_TAGS = {}
for _spec in LANDUSE_TAG_MAP.values():
    for _key, _values in _spec.items():
        OSM_TAGS.setdefault(_key, set()).update(_values)
OSM_TAGS = {key: sorted(values) for key, values in OSM_TAGS.items()}


def classify_landuse_tags(tags):
    """Map a feature's OSM tags to a target category, or None if unmatched."""
    for category in TARGET_CATEGORIES:
        spec = LANDUSE_TAG_MAP[category]
        for tag_key, values in spec.items():
            if tags.get(tag_key) in values:
                return category
    return None


def _row_category(row):
    """Classify one GeoDataFrame row, reading only string tag values."""
    tags = {
        key: row.get(key)
        for key in ("landuse", "leisure", "natural")
        if isinstance(row.get(key), str)
    }
    return classify_landuse_tags(tags)


def fetch_landuse(lat, lng, radius):
    """Fetch and classify OSM land-use polygons within `radius` m of a point.

    Returns a GeoDataFrame (EPSG:4326) with a ``landuse`` column holding the
    target category and a ``geometry`` column -- shaped exactly like the
    bundled dataset so the existing breakdown code consumes it unchanged. An
    empty GeoDataFrame means "queried fine, nothing here"; ``None`` means the
    query failed and the caller should fall back to the offline dataset.
    """
    # Imported lazily: osmnx is heavy and only needed at request time, which
    # also keeps the pure-classifier unit tests fast and dependency-light.
    import geopandas as gpd
    import osmnx as ox
    from osmnx._errors import InsufficientResponseError

    try:
        gdf = ox.features_from_point((lat, lng), tags=OSM_TAGS, dist=radius)
    except InsufficientResponseError:
        # No matching features in range -- a valid "empty" answer.
        return gpd.GeoDataFrame({"landuse": []}, geometry=[], crs="EPSG:4326")
    except Exception:
        # Network/Overpass error -- signal failure so the caller can fall back.
        return None

    # Only polygonal features have area; drop stray points/lines.
    gdf = gdf[gdf.geom_type.isin(["Polygon", "MultiPolygon"])].copy()
    if gdf.empty:
        return gpd.GeoDataFrame({"landuse": []}, geometry=[], crs="EPSG:4326")

    gdf["landuse"] = gdf.apply(_row_category, axis=1)
    gdf = gdf[gdf["landuse"].notna()]

    result = gpd.GeoDataFrame(
        {"landuse": gdf["landuse"].values},
        geometry=gdf.geometry.values,
        crs=gdf.crs,
    )
    if result.crs is None or result.crs.to_epsg() != 4326:
        result = result.to_crs("EPSG:4326")
    return result
