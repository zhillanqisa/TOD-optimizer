import json
import os

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import geopandas as gpd
from shapely.geometry import Point

from amenities import fetch_amenities
from geocode import search as geocode_search
from landuse_live import fetch_landuse
from scoring import tod_score

app = FastAPI(title="TOD Optimizer API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class BufferRequest(BaseModel):
    lat: float
    lng: float
    radius: float  # in meters


# ---------------------------------------------------------------------------
# Land-use data
# ---------------------------------------------------------------------------
# Land use is fetched LIVE from OpenStreetMap per request (landuse_live.py), so
# the app works for any location in Java. The bundled synthetic dataset below
# is only an OFFLINE FALLBACK used when the live OSM query fails. Generate it
# with: python generate_landuse.py
LANDUSE_PATH = os.path.join(os.path.dirname(__file__), "data", "landuse.geojson")
LANDUSE_COLUMN = "landuse"  # property holding the category
TARGET_CATEGORIES = ["commercial", "residential", "green"]


def load_landuse():
    """Read the bundled fallback dataset once at startup, normalized to WGS84."""
    if not os.path.isfile(LANDUSE_PATH):
        return None
    gdf = gpd.read_file(LANDUSE_PATH)
    if gdf.crs is None:
        gdf = gdf.set_crs("EPSG:4326")
    elif gdf.crs.to_epsg() != 4326:
        gdf = gdf.to_crs("EPSG:4326")
    return gdf


# Offline fallback, loaded once (reprojected per-request as needed).
LANDUSE_FALLBACK = load_landuse()


# ---------------------------------------------------------------------------
# Java region directory (for the province -> kabupaten/kota picker)
# ---------------------------------------------------------------------------
REGIONS_PATH = os.path.join(os.path.dirname(__file__), "data", "java_regions.json")


def load_regions():
    """Load the bundled Java kabupaten/kota directory (generate it with
    `python generate_java_regions.py`). Returns an empty directory if missing."""
    if not os.path.isfile(REGIONS_PATH):
        return {"generated": None, "provinces": [], "regions": []}
    with open(REGIONS_PATH, encoding="utf-8") as f:
        return json.load(f)


JAVA_REGIONS = load_regions()


def landuse_breakdown(buffer_geom_utm, utm_crs, landuse_gdf):
    """Clip the land-use layer to the buffer and compute area share per category.

    `landuse_gdf` is the land-use source (live OSM, or the offline fallback) in
    EPSG:4326 with a `landuse` category column, or None if unavailable. Areas
    are measured in the buffer's metric UTM CRS so percentages are accurate and
    relative to the total buffer area.
    """
    buffer_area = float(buffer_geom_utm.area)  # m^2
    breakdown = {
        "available": landuse_gdf is not None,
        "buffer_area_km2": round(buffer_area / 1e6, 4),
        "stats": [],
    }

    grouped = {}
    if landuse_gdf is not None and not landuse_gdf.empty and buffer_area > 0:
        landuse_utm = landuse_gdf.to_crs(utm_crs)
        buffer_gdf = gpd.GeoDataFrame(geometry=[buffer_geom_utm], crs=utm_crs)
        # Intersection: clip land-use polygons to the buffer boundary.
        clipped = gpd.clip(landuse_utm, buffer_gdf)
        if not clipped.empty:
            clipped = clipped.assign(_area=clipped.geometry.area)
            grouped = clipped.groupby(LANDUSE_COLUMN)["_area"].sum().to_dict()

    covered = 0.0
    for cat in TARGET_CATEGORIES:
        area = float(grouped.get(cat, 0.0))
        pct = round(area / buffer_area * 100, 2) if buffer_area else 0.0
        covered += pct
        breakdown["stats"].append({
            "category": cat,
            "area_km2": round(area / 1e6, 4),
            "percent": pct,
        })
    # Whatever the buffer covers that isn't one of the target categories
    # (gaps, water, uncovered area, other classes).
    breakdown["other_percent"] = round(max(0.0, 100.0 - covered), 2)
    return breakdown


@app.post("/api/buffer")
async def create_buffer(req: BufferRequest):
    if not (-90 <= req.lat <= 90) or not (-180 <= req.lng <= 180):
        raise HTTPException(status_code=422, detail="Invalid coordinates.")
    if req.radius <= 0:
        raise HTTPException(status_code=422, detail="Radius must be greater than zero.")

    point = Point(req.lng, req.lat)
    gdf = gpd.GeoDataFrame(geometry=[point], crs="EPSG:4326")

    # Auto-select the best UTM zone for the given coordinate so the buffer
    # distance is accurate in meters (avoids Web Mercator distortion).
    utm_crs = gdf.estimate_utm_crs()
    gdf_utm = gdf.to_crs(utm_crs)

    gdf_utm["geometry"] = gdf_utm.geometry.buffer(req.radius)
    buffer_geom_utm = gdf_utm.geometry.iloc[0]

    # Land use, fetched live from OpenStreetMap for this catchment. On a live
    # failure (None) fall back to the bundled offline dataset so the app keeps
    # working; an empty result is a valid "nothing mapped here" answer.
    landuse_gdf = fetch_landuse(req.lat, req.lng, req.radius)
    source = "osm"
    if landuse_gdf is None:
        landuse_gdf = LANDUSE_FALLBACK
        source = "fallback" if LANDUSE_FALLBACK is not None else "unavailable"

    # Spatial intersection with the land-use layer (in the metric CRS).
    landuse = landuse_breakdown(buffer_geom_utm, utm_crs, landuse_gdf)
    landuse["source"] = source

    # TOD Readiness score derived from the land-use mix (ITDP MIX-aligned).
    score = tod_score(landuse)

    gdf_wgs84 = gdf_utm.to_crs("EPSG:4326")

    return {
        "buffer": json.loads(gdf_wgs84.to_json()),
        "landuse": landuse,
        "score": score,
    }


@app.post("/api/amenities")
async def amenities_inventory(req: BufferRequest):
    """Daily-needs amenities (schools, healthcare, food, parks) in the catchment.

    Separate from /api/buffer so a slow Overpass query never delays the buffer
    and score. Always returns 200 with an `available` flag; on an Overpass
    failure `available` is false and `error` explains why.
    """
    if not (-90 <= req.lat <= 90) or not (-180 <= req.lng <= 180):
        raise HTTPException(status_code=422, detail="Invalid coordinates.")
    if req.radius <= 0:
        raise HTTPException(status_code=422, detail="Radius must be greater than zero.")

    return fetch_amenities(req.lat, req.lng, req.radius)


@app.get("/api/regions")
async def regions():
    """Java's provinces and their kabupaten/kota (for the region picker)."""
    return JAVA_REGIONS


@app.get("/api/geocode")
async def geocode_place(q: str):
    """Search for a place in Java by name; returns matching coordinates."""
    if not q or not q.strip():
        raise HTTPException(status_code=422, detail="Search query is required.")
    return geocode_search(q.strip())


@app.get("/api/health")
async def health():
    """Lightweight endpoint for deploy-platform health checks."""
    return {"status": "ok"}


# In production the React app is built to frontend/dist and served by FastAPI
# from the same origin, so the frontend's relative fetch('/api/buffer') works
# with no CORS or proxy. This block is skipped during local dev (no dist
# folder yet) where the Vite dev server serves the frontend instead.
# Mounted LAST so the /api/* routes declared above always take precedence.
FRONTEND_DIST = os.path.join(os.path.dirname(__file__), "frontend", "dist")
if os.path.isdir(FRONTEND_DIST):
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="static")
