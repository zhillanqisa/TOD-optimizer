import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { fetchAmenities, fetchBuffer, type AmenitiesResponse, type BufferResponse, type LatLng } from "@/lib/tod-api";
import RegionPicker from "./RegionPicker";
import ScoreCard from "./ScoreCard";
import ServicesPanel from "./ServicesPanel";
import LandUseChart from "./LandUseChart";

const MapView = lazy(() => import("./MapView"));
const DEFAULT_CENTER: LatLng = { lat: -6.2088, lng: 106.8456 };

export default function TodApp() {
  const [center, setCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [flyTarget, setFlyTarget] = useState<LatLng | null>(null);
  const [radius, setRadius] = useState(800);
  const [label, setLabel] = useState<string>("Jakarta · default view");
  const [buffer, setBuffer] = useState<BufferResponse | null>(null);
  const [amenities, setAmenities] = useState<AmenitiesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickPoint = useCallback((p: LatLng, lbl?: string) => {
    setCenter(p);
    setFlyTarget({ ...p });
    setLabel(lbl ?? `${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}`);
  }, []);

  async function generate() {
    setLoading(true); setError(null);
    try {
      const [b, a] = await Promise.all([
        fetchBuffer({ ...center, radius }),
        fetchAmenities({ ...center, radius }),
      ]);
      setBuffer(b); setAmenities(a);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate analysis.");
    } finally { setLoading(false); }
  }

  const walkMinutes = useMemo(() => Math.round((radius / 80) * 10) / 10, [radius]);
  const heroStats = [
    { k: "Radius", v: `${radius} m`, sub: `${walkMinutes} min walk` },
    { k: "Score", v: buffer ? `${buffer.score.score}` : "—", sub: buffer ? `Grade ${buffer.score.grade}` : "run analysis" },
    { k: "Needs met", v: amenities ? `${amenities.needs_met}/${amenities.needs_total}` : "—", sub: "daily services" },
    { k: "Amenities", v: amenities ? `${amenities.categories.reduce((n, c) => n + c.count, 0)}` : "—", sub: "in catchment" },
  ];

  return (
    <div className="tod-canvas min-h-screen text-foreground">
      <header className="border-b border-border/70">
        <div className="mx-auto max-w-[1600px] px-4 py-3 sm:px-6 sm:py-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-primary-foreground">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4}>
                  <circle cx="12" cy="12" r="3.2" />
                  <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M5.6 18.4l2-2M16.4 7.6l2-2" strokeLinecap="round" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="tod-eyebrow">Transit-Oriented Development · Java</div>
                <h1 className="truncate font-display text-xl font-black tracking-tight sm:text-2xl">TOD Optimizer</h1>
              </div>
            </div>
            <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
              <a className="hover:text-gold" href="#analysis">Analysis</a>
              <a className="hover:text-gold" href="#services">Services</a>
              <a className="hover:text-gold" href="#landuse">Land use</a>
            </nav>
          </div>
          <div className="mt-3 h-px tod-hairline opacity-60" />
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 pb-14 pt-6 sm:px-6">
        <section className="grid grid-cols-1 items-end gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>
            <div className="tod-eyebrow">Catchment analysis</div>
            <h2 className="mt-2 font-display text-3xl font-black leading-[1.05] tracking-tight sm:text-5xl">
              Measure how <span className="text-gold">transit-supportive</span> any location in Java is.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Pick a location, set a walking radius, and get its land-use mix, nearby services, and a TOD readiness score.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {heroStats.map((s) => (
              <div key={s.k} className="tod-panel rounded-xl px-4 py-3">
                <div className="tod-eyebrow !text-[10px] !tracking-[0.18em] text-muted-foreground">{s.k}</div>
                <div className="mt-1 font-display text-2xl font-black tabular-nums leading-none">{s.v}</div>
                <div className="mt-1 text-[11px] text-muted-foreground">{s.sub}</div>
              </div>
            ))}
          </div>
        </section>

        <section id="analysis" className="tod-panel mt-8 rounded-2xl p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] lg:items-end">
            <div>
              <div className="tod-eyebrow">Catchment picker</div>
              <div className="mt-2">
                <RegionPicker onPick={(p) => pickPoint({ lat: p.lat, lng: p.lng }, p.label)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-elevated/60 p-3">
                <div className="tod-eyebrow !text-[10px]">Selected</div>
                <div className="mt-1 truncate font-mono text-sm">{center.lat.toFixed(5)}, {center.lng.toFixed(5)}</div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">{label}</div>
              </div>
              <label className="block rounded-xl border border-border bg-elevated/60 p-3">
                <span className="tod-eyebrow !text-[10px]">Walk radius (m)</span>
                <input type="number" min={100} max={3000} step={50} value={radius}
                  onChange={(e) => setRadius(Math.max(100, Math.min(3000, Number(e.target.value) || 0)))}
                  className="mt-1 w-full bg-transparent font-display text-xl font-bold tabular-nums text-foreground focus:outline-none" />
                <input type="range" min={200} max={2000} step={50} value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))} className="mt-1 w-full accent-[var(--gold)]" />
              </label>
            </div>
            <div className="flex flex-col gap-2 lg:items-end">
              <button onClick={generate} disabled={loading}
                className="group relative w-full overflow-hidden rounded-xl bg-gold px-6 py-3 font-display text-sm font-bold uppercase tracking-widest text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 lg:w-auto">
                <span className="relative z-10">{loading ? "Analyzing…" : "Generate report"}</span>
                <span className="absolute inset-y-0 -left-8 z-0 w-8 -skew-x-12 bg-white/25 transition-all duration-500 group-hover:left-full" />
              </button>
              {error && <p className="rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs text-destructive">{error}</p>}
            </div>
          </div>
        </section>

        <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <figure className="tod-panel overflow-hidden rounded-2xl">
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
              <div className="tod-eyebrow">Live catchment</div>
              <div className="hidden text-xs text-muted-foreground sm:block">Click the map to recenter · drag to explore</div>
            </div>
            <div className="h-[52vh] min-h-[380px] w-full lg:h-[62vh]">
              <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted-foreground">Loading map…</div>}>
                <MapView center={center} flyTarget={flyTarget} buffer={buffer?.buffer ?? null} amenities={amenities} onPick={(p) => pickPoint(p)} />
              </Suspense>
            </div>
            <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/70 px-4 py-2.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-cat-school" /> Schools</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-cat-healthcare" /> Healthcare</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-cat-food" /> Fresh food</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-cat-park" /> Parks</span>
              <span className="ml-auto tabular-nums text-muted-foreground/80">{radius} m · ~{walkMinutes} min walk</span>
            </figcaption>
          </figure>
          <div className="min-w-0"><ScoreCard score={buffer?.score ?? null} loading={loading} error={error} /></div>
        </section>

        <section id="services" className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          <ServicesPanel data={amenities} loading={loading} error={error} />
          <div id="landuse"><LandUseChart data={buffer?.landuse ?? null} loading={loading} error={error} /></div>
        </section>

        <footer className="mt-10 border-t border-border/60 pt-4 text-center text-xs text-muted-foreground">
          <div className="mx-auto h-px w-24 tod-hairline opacity-50" />
          <p className="mt-3">Map data © OpenStreetMap contributors · Tiles © CARTO · <span className="ml-1 text-gold">TOD Optimizer</span></p>
        </footer>
      </main>
    </div>
  );
}
