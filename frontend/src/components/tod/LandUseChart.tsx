import type { BufferResponse } from "@/lib/tod-api";

const CAT_COLOR: Record<string, string> = {
  commercial: "var(--cat-commercial)", residential: "var(--cat-residential)",
  green: "var(--cat-green)", other: "var(--cat-other)",
};
const CAT_LABEL: Record<string, string> = {
  commercial: "Commercial", residential: "Residential", green: "Green", other: "Other",
};

export default function LandUseChart({ data, loading, error }: {
  data: BufferResponse["landuse"] | null; loading: boolean; error: string | null;
}) {
  const size = 176, r = 70, stroke = 22, C = 2 * Math.PI * r;

  // The backend keeps `other_percent` separate from `stats`; fold it back in as
  // a slice so the donut and legend account for the whole catchment.
  const stats = (() => {
    if (!data) return [] as BufferResponse["landuse"]["stats"];
    const list = [...data.stats];
    if (data.other_percent > 0 && !list.some((s) => s.category === "other")) {
      list.push({ category: "other", percent: data.other_percent, area_km2: 0 });
    }
    return list;
  })();

  let acc = 0;
  const slices = stats.map((s) => {
    const dash = (s.percent / 100) * C;
    const seg = { ...s, dash, offset: -acc };
    acc += dash;
    return seg;
  });

  return (
    <section className="tod-panel h-full rounded-2xl p-5">
      <header className="mb-3">
        <div className="tod-eyebrow">Composition</div>
        <h2 className="mt-1 font-display text-lg font-black">Land use in catchment</h2>
      </header>
      {loading && (
        <div className="flex items-center gap-4">
          <div className="h-44 w-44 animate-pulse rounded-full bg-elevated" />
          <div className="flex-1 space-y-2">{[0,1,2,3].map((i) => <div key={i} className="h-4 animate-pulse rounded bg-elevated" />)}</div>
        </div>
      )}
      {error && !loading && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">{error}</p>}
      {!loading && !error && !data && <p className="text-sm text-muted-foreground">No catchment selected.</p>}
      {data && !loading && (
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <div className="relative shrink-0">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 drop-shadow-[0_10px_20px_rgba(0,0,0,0.35)]">
              <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--elevated)" strokeWidth={stroke} />
              {slices.map((s) => (
                <circle key={s.category} cx={size/2} cy={size/2} r={r} fill="none"
                  stroke={CAT_COLOR[s.category] ?? "var(--cat-other)"} strokeWidth={stroke}
                  strokeDasharray={`${s.dash} ${C - s.dash}`} strokeDashoffset={s.offset} strokeLinecap="butt" />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="text-center">
                <div className="font-display text-3xl font-black tabular-nums leading-none">{Math.round(100 - data.other_percent)}%</div>
                <div className="mt-1 text-[10px] uppercase tracking-widest text-muted-foreground">developed</div>
              </div>
            </div>
          </div>
          <ul className="w-full space-y-2">
            {stats.map((s) => (
              <li key={s.category} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: CAT_COLOR[s.category] ?? "var(--cat-other)" }} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{CAT_LABEL[s.category] ?? s.category}</div>
                  <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-elevated">
                    <div className="h-full rounded-full"
                      style={{ width: `${Math.max(2, s.percent)}%`, background: CAT_COLOR[s.category] ?? "var(--cat-other)" }} />
                  </div>
                </div>
                <span className="font-display text-sm font-bold tabular-nums">{Math.round(s.percent)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
