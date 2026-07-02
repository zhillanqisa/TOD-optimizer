---
title: TOD Optimizer
emoji: 🚇
colorFrom: green
colorTo: yellow
sdk: docker
app_port: 8000
pinned: false
---

# TOD Optimizer

A web tool for Transit-Oriented Development (TOD) analysis across the island of
Java, Indonesia. Pick any location, set a walking radius, and get a TOD
readiness score from the surrounding land use and access to daily services.

## What it does

- **Walk-shed catchment** — draws an accurate circular buffer around a chosen
  transit stop, measured in the correct UTM zone.
- **TOD Readiness score (0–100, A–F)** — aligned with the ITDP TOD Standard's
  MIX principle, computed from the land-use mix (mixed-use balance, developed
  coverage, green space), with plain-language recommendations.
- **Live land use** — commercial, residential, and green shares for the
  catchment, fetched from OpenStreetMap.
- **Access to local services** — counts nearby schools, healthcare, fresh food,
  and parks from OpenStreetMap.
- **Region picker** — province and kabupaten/kota dropdowns for all of Java,
  plus free-text place search.

## Tech

- Backend: FastAPI, GeoPandas, Shapely, pyproj, OSMnx. Land use and amenities
  come live from the OpenStreetMap Overpass API; place search uses Nominatim.
- Frontend: React, Vite, Leaflet, Tailwind CSS. FastAPI serves the built
  frontend, so the whole app runs as a single service.

## Run locally

```
python -m venv venv
venv\Scripts\python.exe -m pip install -r requirements.txt

cd frontend
npm install
npm run build
cd ..

venv\Scripts\python.exe -m uvicorn main:app
```

Then open http://127.0.0.1:8000

## Data

Land use, amenities, and place search are queried live from OpenStreetMap. The
Java regency/city directory lives in `data/java_regions.json` (regenerate with
`python generate_java_regions.py`); `data/landuse.geojson` is an offline
fallback used only when the live query fails.
