import type { AmenitiesResponse } from "@/lib/tod-api";

// Keys match the real backend amenity categories (singular: school / park).
const CAT_DOT: Record<string, string> = {
  school: "bg-cat-school", healthcare: "bg-cat-healthcare",
  food: "bg-cat-food", park: "bg-cat-park",
};

export default function ServicesPanel({ data, loading, error }: {
  data: AmenitiesResponse | null; loading: boolean; error: string | null;
}) {
  // A fetch that reached the backend but couldn't reach OpenStreetMap comes
  // back with available:false — show that honestly instead of a fake "0/4".
  const unavailable = !!data && !data.available;
  const ok = !!data && data.available;
  const pct = ok ? Math.round((data!.needs_met / Math.max(1, data!.needs_total)) * 100) : 0;

  return (
    <section className="tod-panel h-full rounded-2xl p-5">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <div className="tod-eyebrow">Access</div>
          <h2 className="mt-1 font-display text-lg font-black">Daily services</h2>
        </div>
        {ok && (
          <div className="text-right">
            <div className="font-display text-2xl font-black leading-none tabular-nums">
              {data!.needs_met}<span className="text-base font-bold text-muted-foreground">/{data!.needs_total}</span>
            </div>
            <div className="text-[10px] uppercase tracking-widest text-muted-foreground">reachable</div>
          </div>
        )}
      </header>
      {ok && (
        <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-elevated">
          <div className="h-full rounded-full bg-gradient-to-r from-accent to-gold" style={{ width: `${pct}%` }} />
        </div>
      )}
      {loading && (
        <div className="mt-4 space-y-2">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-11 animate-pulse rounded-lg bg-elevated" />)}
        </div>
      )}
      {error && !loading && <p className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">{error}</p>}
      {unavailable && !loading && !error && (
        <p className="mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
          {data!.error || "Couldn't reach OpenStreetMap for amenities. Generate again in a moment."}
        </p>
      )}
      {!loading && !error && !data && <p className="mt-4 text-sm text-muted-foreground">No catchment selected.</p>}
      {ok && !loading && (
        <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {data.categories.map((c) => (
            <li key={c.key}
              className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border p-3 transition ${
                c.present ? "border-gold/25 bg-gold/5" : "border-border bg-elevated/40"
              }`}>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${CAT_DOT[c.key] ?? "bg-muted"}`} />
              <div className="min-w-0">
                <div className="truncate font-display text-sm font-bold">{c.label}</div>
                <div className="text-[11px] tabular-nums text-muted-foreground">{c.count} found</div>
              </div>
              {c.present
                ? <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-grade-a/20 text-grade-a">✓</span>
                : <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-grade-f/20 text-grade-f">✕</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
