import { useEffect, useMemo, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  GeoJSON,
  CircleMarker,
  Popup,
  useMapEvents,
  useMap,
} from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'

// Vite bundles assets, so Leaflet's default marker icon URLs break.
// Re-point them at the bundled image files.
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

// Default view: the whole island of Java. Users then pick a region or search.
const DEFAULT_CENTER = [-7.5, 110.5]
const DEFAULT_ZOOM = 7

const LANDUSE_COLORS = {
  commercial: '#f59e0b',
  residential: '#3b82f6',
  green: '#22c55e',
  other: '#475569',
}

// Color for each A–F grade, also used to tint the score number and bars.
const GRADE_COLORS = {
  A: '#22c55e',
  B: '#84cc16',
  C: '#f59e0b',
  D: '#f97316',
  F: '#ef4444',
}

// Per-category color + label for the amenity inventory (panel + map pins).
const AMENITY_COLORS = {
  school: '#a855f7',
  healthcare: '#ef4444',
  food: '#f59e0b',
  park: '#22c55e',
}
const AMENITY_LABELS = {
  school: 'School',
  healthcare: 'Healthcare',
  food: 'Fresh food',
  park: 'Park',
}

// Captures map clicks and reports the chosen coordinate to the parent.
function ClickHandler({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect({ lat: e.latlng.lat, lng: e.latlng.lng })
    },
  })
  return null
}

// Zooms the map to fit the buffer polygon whenever a new one arrives.
function FitToBuffer({ data }) {
  const map = useMap()
  useEffect(() => {
    if (!data) return
    const bounds = L.geoJSON(data).getBounds()
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [40, 40] })
    }
  }, [data, map])
  return null
}

// Flies the map to a chosen region/search target whenever it changes.
function FlyTo({ target }) {
  const map = useMap()
  useEffect(() => {
    if (!target) return
    map.flyTo([target.lat, target.lng], target.zoom ?? 14)
  }, [target, map])
  return null
}

// Donut chart of land-use composition inside the catchment.
function LandUseChart({ landuse }) {
  if (!landuse) return null

  const data = landuse.stats.map((s) => ({
    name: s.category,
    value: s.percent,
    area: s.area_km2,
  }))
  if (landuse.other_percent > 0) {
    data.push({ name: 'other', value: landuse.other_percent, area: null })
  }

  const hasData = data.some((d) => d.value > 0)

  return (
    <div className="chart">
      <h2>Land use in catchment</h2>
      {!hasData ? (
        <p className="muted-note">No land-use data overlaps this area.</p>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                innerRadius={48}
                outerRadius={78}
                paddingAngle={2}
                stroke="none"
              >
                {data.map((d) => (
                  <Cell key={d.name} fill={LANDUSE_COLORS[d.name] || '#64748b'} />
                ))}
              </Pie>
              <Tooltip
                formatter={(value, name) => [`${value}%`, name]}
                contentStyle={{ fontSize: 13, borderRadius: 6 }}
              />
            </PieChart>
          </ResponsiveContainer>
          <ul className="legend">
            {data.map((d) => (
              <li key={d.name}>
                <span
                  className="swatch"
                  style={{ background: LANDUSE_COLORS[d.name] || '#64748b' }}
                />
                <span className="legend-name">{d.name}</span>
                <span className="legend-val">{d.value}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

// TOD Readiness score card: a big number + grade, the component breakdown,
// and plain-language recommendations for the planner.
function TodScore({ score }) {
  if (!score) return null

  if (!score.available) {
    return (
      <div className="score">
        <h2>TOD Readiness</h2>
        <p className="muted-note">
          Score unavailable — no land-use data overlaps this catchment.
        </p>
      </div>
    )
  }

  const color = GRADE_COLORS[score.grade] || '#64748b'

  return (
    <div className="score">
      <h2>TOD Readiness</h2>

      <div className="score-head">
        <span className="score-number" style={{ color }}>
          {score.score}
        </span>
        <span className="score-outof">/100</span>
        <span className="grade-badge" style={{ background: color }}>
          {score.grade}
        </span>
      </div>

      <ul className="score-components">
        {score.components.map((c) => (
          <li key={c.key}>
            <span className="comp-label">
              {c.label} <span className="comp-weight">{c.weight}%</span>
            </span>
            <span className="comp-bar">
              <span
                className="comp-fill"
                style={{ width: `${c.value}%`, background: color }}
              />
            </span>
            <span className="comp-val">{c.value}</span>
          </li>
        ))}
      </ul>

      {score.recommendations.length > 0 && (
        <ul className="recommendations">
          {score.recommendations.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      )}

      <p className="score-method">
        Measures the ITDP MIX principle from land use. Walk, Connect &amp;
        Density need further data.
      </p>
    </div>
  )
}

// "Access to local services" panel: a daily-needs checklist from live
// OpenStreetMap amenities, with its own loading and error states.
function AmenityPanel({ amenities, loading, error }) {
  if (!loading && !error && !amenities) return null

  return (
    <div className="amenities">
      <h2>Access to local services</h2>

      {loading && (
        <p className="muted-note">Loading amenities from OpenStreetMap…</p>
      )}

      {!loading && error && <p className="amenity-error">{error}</p>}

      {!loading && !error && amenities && !amenities.available && (
        <p className="amenity-error">
          {amenities.error || 'Amenities unavailable.'}
        </p>
      )}

      {!loading && !error && amenities && amenities.available && (
        <>
          <div className="needs-summary">
            <span className="needs-count">{amenities.needs_met}</span>
            <span className="needs-of">/ {amenities.needs_total}</span>
            <span className="needs-label">daily needs reachable</span>
          </div>

          <ul className="needs-list">
            {amenities.categories.map((c) => (
              <li key={c.key}>
                <span
                  className="need-mark"
                  style={{ color: c.present ? AMENITY_COLORS[c.key] : '#475569' }}
                >
                  {c.present ? '✓' : '✗'}
                </span>
                <span
                  className="need-dot"
                  style={{ background: AMENITY_COLORS[c.key] }}
                />
                <span className="need-name">{c.label}</span>
                <span className="need-count">{c.count}</span>
              </li>
            ))}
          </ul>

          <p className="score-method">Live data from OpenStreetMap (Overpass).</p>
        </>
      )}
    </div>
  )
}

// Province -> kabupaten/kota dropdowns plus a free-text place search; both fly
// the map to the chosen location anywhere in Java.
function RegionPicker({ onFlyTo }) {
  const [data, setData] = useState(null) // { provinces, regions }
  const [province, setProvince] = useState('')
  const [regionName, setRegionName] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(null)

  useEffect(() => {
    fetch('/api/regions')
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ provinces: [], regions: [] }))
  }, [])

  const regionsInProvince = useMemo(
    () => (data ? data.regions.filter((r) => r.province === province) : []),
    [data, province],
  )

  function selectRegion(name) {
    setRegionName(name)
    const r = regionsInProvince.find((x) => x.name === name)
    if (r) onFlyTo({ lat: r.lat, lng: r.lng, zoom: 13 })
  }

  async function runSearch(e) {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    setSearching(true)
    setSearchError(null)
    setResults(null)
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`)
      const d = await res.json()
      if (!d.available) {
        setSearchError(d.error || 'Search failed.')
        return
      }
      setResults(d.results)
      if (d.results.length > 0) {
        const top = d.results[0]
        onFlyTo({ lat: top.lat, lng: top.lng, zoom: 14 })
      }
    } catch {
      setSearchError('Could not reach the place search.')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="region-picker">
      <div className="field">
        <label htmlFor="province">Province</label>
        <select
          id="province"
          value={province}
          onChange={(e) => {
            setProvince(e.target.value)
            setRegionName('')
          }}
        >
          <option value="">All of Java…</option>
          {data?.provinces.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      {province && (
        <div className="field">
          <label htmlFor="kabkota">Regency / City</label>
          <select
            id="kabkota"
            value={regionName}
            onChange={(e) => selectRegion(e.target.value)}
          >
            <option value="">Choose kabupaten/kota…</option>
            {regionsInProvince.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <form className="field" onSubmit={runSearch}>
        <label htmlFor="place-search">Or search a place</label>
        <div className="search-row">
          <input
            id="place-search"
            type="text"
            placeholder="e.g. Stasiun Gambir"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" disabled={searching || !query.trim()}>
            {searching ? '…' : 'Go'}
          </button>
        </div>
      </form>

      {searchError && <p className="amenity-error">{searchError}</p>}
      {results && results.length === 0 && (
        <p className="muted-note">No places found in Java.</p>
      )}
      {results && results.length > 0 && (
        <ul className="search-results">
          {results.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => onFlyTo({ lat: r.lat, lng: r.lng, zoom: 15 })}
              >
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function App() {
  const [position, setPosition] = useState(null) // { lat, lng }
  const [radius, setRadius] = useState(800) // meters
  const [buffer, setBuffer] = useState(null) // GeoJSON FeatureCollection
  const [landuse, setLanduse] = useState(null) // land-use breakdown
  const [score, setScore] = useState(null) // TOD readiness score
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [amenities, setAmenities] = useState(null) // OSM amenity inventory
  const [amenitiesLoading, setAmenitiesLoading] = useState(false)
  const [amenitiesError, setAmenitiesError] = useState(null)
  const [flyTarget, setFlyTarget] = useState(null) // region/search map target

  async function generateBuffer() {
    if (!position) {
      setError('Click on the map to choose a center point first.')
      return
    }
    const meters = Number(radius)
    if (!Number.isFinite(meters) || meters <= 0) {
      setError('Radius must be a number greater than zero.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/buffer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lat: position.lat,
          lng: position.lng,
          radius: meters,
        }),
      })
      if (!res.ok) {
        const detail = await res.json().catch(() => null)
        throw new Error(detail?.detail || `Request failed (${res.status})`)
      }
      const data = await res.json()
      setBuffer(data.buffer)
      setLanduse(data.landuse)
      setScore(data.score)
      // Fetch amenities separately so the slow Overpass call doesn't block the
      // buffer + score from rendering immediately.
      loadAmenities(position.lat, position.lng, meters)
    } catch (err) {
      // A network/proxy failure usually means the FastAPI backend isn't running.
      setError(
        err.message === 'Failed to fetch'
          ? 'Could not reach the backend. Is uvicorn running on port 8000?'
          : err.message,
      )
      setBuffer(null)
      setLanduse(null)
      setScore(null)
      setAmenities(null)
      setAmenitiesError(null)
    } finally {
      setLoading(false)
    }
  }

  // Pulls daily-needs amenities for the catchment; manages its own loading/
  // error state so the rest of the UI stays responsive while Overpass works.
  async function loadAmenities(lat, lng, meters) {
    setAmenitiesLoading(true)
    setAmenitiesError(null)
    setAmenities(null)
    try {
      const res = await fetch('/api/amenities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng, radius: meters }),
      })
      if (!res.ok) {
        const detail = await res.json().catch(() => null)
        throw new Error(detail?.detail || `Request failed (${res.status})`)
      }
      setAmenities(await res.json())
    } catch (err) {
      setAmenitiesError(
        err.message === 'Failed to fetch'
          ? 'Could not reach the backend for amenities.'
          : err.message,
      )
    } finally {
      setAmenitiesLoading(false)
    }
  }

  // Catchment area of the walk-shed circle: A = pi * r^2.
  const areaKm2 = useMemo(
    () => (Math.PI * Number(radius) ** 2) / 1_000_000,
    [radius],
  )

  return (
    <div className="app">
      <aside className="sidebar">
        <h1>TOD Optimizer</h1>
        <p className="subtitle">Transit catchment analysis · all of Java</p>

        <RegionPicker onFlyTo={setFlyTarget} />

        <div className="field">
          <label>Selected center</label>
          <div className="coord-box">
            {position ? (
              <>
                Lat: {position.lat.toFixed(5)}
                <br />
                Lng: {position.lng.toFixed(5)}
              </>
            ) : (
              <span className="muted">Click anywhere on the map…</span>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor="radius">Walk radius (meters)</label>
          <input
            id="radius"
            type="number"
            min="1"
            step="50"
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
          />
        </div>

        <button
          className="generate"
          onClick={generateBuffer}
          disabled={loading || !position}
        >
          {loading ? 'Generating…' : 'Generate Buffer'}
        </button>

        {error && <div className="error">{error}</div>}

        <div className="stats">
          <div className="stat">
            <span className="label">Radius</span>
            <span>{Number(radius).toLocaleString()} m</span>
          </div>
          <div className="stat">
            <span className="label">Catchment area</span>
            <span>{areaKm2.toFixed(2)} km²</span>
          </div>
        </div>

        <TodScore score={score} />

        <p className="hint">
          Pick a regency/city or search a place to jump there, click a transit
          stop to set the center, choose a walk radius, then Generate. Land use
          and amenities are pulled live from OpenStreetMap for anywhere in Java.
        </p>
      </aside>

      <MapContainer
        className="map"
        center={DEFAULT_CENTER}
        zoom={DEFAULT_ZOOM}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <ClickHandler onSelect={setPosition} />
        <FlyTo target={flyTarget} />

        {position && <Marker position={[position.lat, position.lng]} />}

        {buffer && (
          <>
            {/* key forces React-Leaflet to re-render the layer with new data */}
            <GeoJSON
              key={JSON.stringify(buffer)}
              data={buffer}
              style={{
                color: '#2563eb',
                weight: 2,
                fillColor: '#3b82f6',
                fillOpacity: 0.25,
              }}
            />
            <FitToBuffer data={buffer} />
          </>
        )}

        {amenities &&
          amenities.available &&
          amenities.points.map((p, i) => (
            <CircleMarker
              key={`${i}-${p.lat}-${p.lng}`}
              center={[p.lat, p.lng]}
              radius={5}
              pathOptions={{
                color: '#0f172a',
                weight: 1,
                fillColor: AMENITY_COLORS[p.category] || '#64748b',
                fillOpacity: 0.9,
              }}
            >
              <Popup>
                {p.name ? `${p.name} — ` : ''}
                {AMENITY_LABELS[p.category] || p.category}
              </Popup>
            </CircleMarker>
          ))}
      </MapContainer>

      <aside className="sidebar sidebar-right">
        {!landuse && !amenities && !amenitiesLoading ? (
          <p className="hint placeholder">
            Generate a buffer to see land use and nearby services for the
            catchment here.
          </p>
        ) : (
          <>
            <AmenityPanel
              amenities={amenities}
              loading={amenitiesLoading}
              error={amenitiesError}
            />
            <LandUseChart landuse={landuse} />
          </>
        )}
      </aside>
    </div>
  )
}
