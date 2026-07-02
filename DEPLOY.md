# TOD Optimizer — Build & Deploy

A single deployable service: **FastAPI serves the built React app** from the same
origin, so the frontend calls `/api/buffer` with no CORS or proxy in production.

```
TOD_Optimizer(Web)/
├── main.py            # FastAPI API + serves frontend/dist in production
├── requirements.txt   # Python deps
├── Dockerfile         # multi-stage: build React -> Python serves it
├── render.yaml        # one-click Render Blueprint
└── frontend/          # React + Vite + Leaflet source
```

---

## 1. Local development (two servers, live reload)

Use this while coding — Vite proxies `/api` to the backend.

```powershell
# Terminal 1 — backend
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload

# Terminal 2 — frontend
cd frontend
npm install
npm run dev          # open http://localhost:5173
```

---

## 2. Test the PRODUCTION build locally (one server)

This mirrors exactly what gets deployed: build the React app, then let FastAPI
serve it on a single port.

```powershell
cd frontend
npm run build        # creates frontend/dist
cd ..
.\venv\Scripts\Activate.ps1
uvicorn main:app      # open http://127.0.0.1:8000  (app + API together)
```

If `http://127.0.0.1:8000` shows the map AND the buffer works, you're deploy-ready.

---

## 3. Deploy with Docker (works on any host)

```powershell
docker build -t tod-optimizer .
docker run -p 8000:8000 tod-optimizer    # open http://localhost:8000
```

Push that image to any container host (Render, Railway, Fly.io, Google Cloud
Run, Azure, a VPS, etc.).

---

## 4. Deploy to Render (free, no Docker knowledge needed)

1. Put this project on GitHub:
   ```powershell
   git init
   git add .
   git commit -m "TOD Optimizer"
   git branch -M main
   git remote add origin https://github.com/<you>/tod-optimizer.git
   git push -u origin main
   ```
2. Go to <https://render.com> → **New → Blueprint** → pick the repo.
   Render reads `render.yaml`, builds the Dockerfile, and gives you a public URL.
3. Health checks hit `/api/health`. Done.

> Note: Render's free tier sleeps after inactivity, so the first request after
> idle takes ~30s to wake. That's expected on the free plan.

---

## 5. Notes for this app (important)

- **Live data:** land use, amenities, and place search are fetched at request
  time from OpenStreetMap (Overpass) and Nominatim. The host just needs normal
  outbound internet (all the platforms above have it). No API keys required.
- **Memory:** `osmnx` + `geopandas` are memory-hungry. Render's free tier
  (512 MB) works for light single-user use but can run out of memory under load
  — if you see the instance restart/OOM, bump to a paid instance or use a host
  with more RAM (Fly.io, Google Cloud Run, Railway).
- **Bundled data:** the Java regency/city directory ships in
  `data/java_regions.json` (regenerate with `python generate_java_regions.py`);
  `data/landuse.geojson` is only the offline fallback. Both are copied into the
  image by the Dockerfile.
- **Mobile:** the UI is responsive, so once it's hosted, just open the public
  URL in any Android (or iOS) browser — no app install needed.
