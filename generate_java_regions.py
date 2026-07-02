"""Generate the Java regency/city (kabupaten/kota) directory for the picker.

Queries OpenStreetMap (Overpass) once for every administrative city/regency
(admin_level=5) in Java's six provinces, derives a clean "Kota X"/"Kabupaten X"
label and a centroid for each, and writes data/java_regions.json.

Run once (needs internet):

    venv\\Scripts\\python.exe generate_java_regions.py

The backend serves the result at GET /api/regions; the frontend uses it for the
province -> kabupaten/kota dropdowns.
"""
import datetime
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

OVERPASS_URL = "https://overpass-api.de/api/interpreter"

# OSM admin_level=4 name -> friendly display name, in the order to show them.
PROVINCES = [
    ("Daerah Khusus Ibukota Jakarta", "DKI Jakarta"),
    ("Banten", "Banten"),
    ("Jawa Barat", "Jawa Barat"),
    ("Jawa Tengah", "Jawa Tengah"),
    ("Daerah Istimewa Yogyakarta", "DI Yogyakarta"),
    ("Jawa Timur", "Jawa Timur"),
]


def overpass(query, retries=5):
    """POST a query, retrying with backoff on rate limits / transient errors."""
    data = urllib.parse.urlencode({"data": query}).encode("utf-8")
    for attempt in range(retries):
        request = urllib.request.Request(
            OVERPASS_URL, data=data, headers={"User-Agent": "TOD-Optimizer/1.0"}
        )
        try:
            with urllib.request.urlopen(request, timeout=180) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except (urllib.error.HTTPError, urllib.error.URLError) as exc:
            code = getattr(exc, "code", None)
            if attempt == retries - 1:
                raise
            wait = 30 * (attempt + 1)  # 30s, 60s, 90s, ...
            print(f"  Overpass {code or exc} — retrying in {wait}s "
                  f"({attempt + 1}/{retries - 1})")
            time.sleep(wait)


def region_type(tags):
    """Kota vs Kabupaten, from official_name (reliable) then place=city."""
    official = tags.get("official_name", "")
    if official.startswith("Kota"):
        return "Kota"
    if official.startswith("Kabupaten"):
        return "Kabupaten"
    if tags.get("place") == "city":
        return "Kota"
    name = tags.get("name", "")
    if name.startswith("Kabupaten") or name.startswith("Kab"):
        return "Kabupaten"
    return "Kota"


def base_name(tags):
    """Clean base name from `name` (correct spelling), stripping any prefix."""
    name = tags.get("name", "")
    for prefix in ("Kabupaten ", "Kab ", "Kota "):
        if name.startswith(prefix):
            return name[len(prefix):]
    return name


def fetch_province(osm_name, display):
    query = f"""[out:json][timeout:120];
area["name"="{osm_name}"]["admin_level"="4"]->.prov;
relation(area.prov)["admin_level"="5"]["boundary"="administrative"];
out center tags;"""
    elements = overpass(query)["elements"]
    regions = []
    for el in elements:
        center = el.get("center")
        tags = el.get("tags", {})
        if not center:
            continue
        regions.append({
            "province": display,
            "name": f"{region_type(tags)} {base_name(tags)}",
            "lat": round(center["lat"], 5),
            "lng": round(center["lon"], 5),
        })
    regions.sort(key=lambda r: r["name"])
    return regions


def main():
    all_regions = []
    for osm_name, display in PROVINCES:
        regions = fetch_province(osm_name, display)
        print(f"{display:14} {len(regions):3} regions")
        all_regions.extend(regions)
        time.sleep(5)  # be gentle with the public Overpass endpoint

    out = {
        "generated": datetime.date.today().isoformat(),
        "provinces": [display for _, display in PROVINCES],
        "regions": all_regions,
    }
    out_dir = os.path.join(os.path.dirname(__file__), "data")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "java_regions.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    print(f"\nWrote {len(all_regions)} regions to {out_path}")


if __name__ == "__main__":
    main()
