# ---- Stage 1: build the React frontend into static files ----
FROM node:20-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: Python backend that also serves the built frontend ----
FROM python:3.11-slim
WORKDIR /app

# shapely / pyproj / pyogrio ship manylinux wheels, so no system GDAL needed.
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py scoring.py amenities.py landuse_live.py geocode.py ./
COPY data ./data
# Bring in the compiled frontend from stage 1 so FastAPI can serve it.
COPY --from=frontend /app/frontend/dist ./frontend/dist

EXPOSE 8000
# $PORT is provided by most hosts (Render/Railway/etc.); fall back to 8000 locally.
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
