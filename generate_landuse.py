"""Generate sample land-use data for the TOD Optimizer demo.

Creates a grid of land-use parcels around Bandung, Indonesia, each tagged with
a `landuse` category (commercial / residential / green). Run once:

    venv\\Scripts\\python.exe generate_landuse.py

Output: data/landuse.geojson (EPSG:4326).

To use REAL data instead, replace data/landuse.geojson (or a .shp) with your
own file that has a `landuse` property using the same category values, and
point LANDUSE_PATH in main.py at it.
"""
import json
import math
import os

CENTER_LAT, CENTER_LNG = -6.9175, 107.6191  # Bandung
HALF_SPAN = 0.045   # degrees each side of center (~5 km) -> ~10 km square
CELL = 0.003        # cell size in degrees (~330 m)


def category(i: int, j: int, ci: float, cj: float) -> str:
    """Deterministic category so the dataset is reproducible.

    - Green space is scattered everywhere (~18%).
    - Commercial clusters near the city center.
    - Everything else is residential.
    """
    noise = ((i * 928371 + j * 1237) % 1000) / 1000.0
    dist_cells = math.hypot(i - ci, j - cj)
    if noise < 0.18:
        return "green"
    if dist_cells < 5 and noise < 0.70:
        return "commercial"
    return "residential"


def main() -> None:
    steps = int((2 * HALF_SPAN) / CELL)
    ci = cj = steps / 2.0
    min_lng = CENTER_LNG - HALF_SPAN
    min_lat = CENTER_LAT - HALF_SPAN

    features = []
    for i in range(steps):          # rows -> latitude
        for j in range(steps):      # cols -> longitude
            lng0 = min_lng + j * CELL
            lat0 = min_lat + i * CELL
            lng1 = lng0 + CELL
            lat1 = lat0 + CELL
            ring = [
                [lng0, lat0],
                [lng1, lat0],
                [lng1, lat1],
                [lng0, lat1],
                [lng0, lat0],
            ]
            features.append({
                "type": "Feature",
                "properties": {"landuse": category(i, j, ci, cj)},
                "geometry": {"type": "Polygon", "coordinates": [ring]},
            })

    fc = {"type": "FeatureCollection", "features": features}

    out_dir = os.path.join(os.path.dirname(__file__), "data")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "landuse.geojson")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(fc, f)

    counts = {}
    for feat in features:
        c = feat["properties"]["landuse"]
        counts[c] = counts.get(c, 0) + 1
    print(f"Wrote {len(features)} parcels to {out_path}")
    print("Category counts:", counts)


if __name__ == "__main__":
    main()
