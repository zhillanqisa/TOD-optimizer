import { useEffect, useMemo, useState } from "react";
import { fetchRegions, geocode, type RegionsResponse } from "@/lib/tod-api";

type Props = { onPick: (p: { lat: number; lng: number; label?: string }) => void };

export default function RegionPicker({ onPick }: Props) {
  const [regions, setRegions] = useState<RegionsResponse | null>(null);
  const [province, setProvince] = useState("");
  const [region, setRegion] = useState("");
  const [q, setQ] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoErr, setGeoErr] = useState<string | null>(null);

  useEffect(() => { fetchRegions().then(setRegions); }, []);
  const filtered = useMemo(() => regions?.regions.filter((r) => r.province === province) ?? [], [regions, province]);

  function handleRegionChange(name: string) {
    setRegion(name);
    const r = filtered.find((x) => x.name === name);
    if (r) onPick({ lat: r.lat, lng: r.lng, label: `${r.name}, ${r.province}` });
  }
  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setGeoLoading(true); setGeoErr(null);
    try {
      const res = await geocode(q);
      if (!res.results.length) setGeoErr("No matches found.");
      else { const r = res.results[0]; onPick({ lat: r.lat, lng: r.lng, label: r.name }); }
    } catch { setGeoErr("Geocode failed."); }
    finally { setGeoLoading(false); }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Province</span>
          <select className="w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40"
            value={province} onChange={(e) => { setProvince(e.target.value); setRegion(""); }}>
            <option value="">Select…</option>
            {regions?.provinces.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Kabupaten / Kota</span>
          <select className="w-full rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground disabled:opacity-50 focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40"
            value={region} disabled={!province} onChange={(e) => handleRegionChange(e.target.value)}>
            <option value="">{province ? "Select…" : "Pick province first"}</option>
            {filtered.map((r) => <option key={r.name} value={r.name}>{r.name}</option>)}
          </select>
        </label>
      </div>
      <form onSubmit={handleSearch} className="space-y-1">
        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Search a place</span>
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Dukuh Atas, Malioboro…"
            className="min-w-0 flex-1 rounded-md border border-border bg-input px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/40" />
          <button type="submit" disabled={geoLoading}
            className="shrink-0 rounded-md border border-border bg-elevated px-3 py-2 text-sm font-medium text-foreground transition hover:bg-secondary disabled:opacity-50">
            {geoLoading ? "…" : "Find"}
          </button>
        </div>
        {geoErr && <p className="text-xs text-destructive">{geoErr}</p>}
      </form>
    </div>
  );
}
