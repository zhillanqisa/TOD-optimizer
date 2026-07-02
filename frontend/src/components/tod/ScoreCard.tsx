import type { BufferResponse } from "@/lib/tod-api";

const GRADE_BG: Record<string, string> = {
  A: "bg-grade-a text-black", B: "bg-grade-b text-black", C: "bg-grade-c text-black",
  D: "bg-grade-d text-black", F: "bg-grade-f text-white",
};

export default function ScoreCard({ score, loading, error }: {
  score: BufferResponse["score"] | null; loading: boolean; error: string | null;
}) {
  // Land use that couldn't be measured comes back available:false / score null;
  // treat it as "not scored" rather than rendering a broken 0 / grade card.
  const ok = !!score && score.available && score.grade != null;
  const s = score?.score ?? 0;
  const dash = 2 * Math.PI * 52;

  return (
    <section className="tod-panel h-full rounded-2xl p-5">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <div className="tod-eyebrow">Score</div>
          <h2 className="mt-1 font-display text-lg font-black">TOD Readiness</h2>
        </div>
        {ok && <span className={`rounded-full px-3 py-1 font-display text-xs font-black tracking-widest ${GRADE_BG[score!.grade]}`}>GRADE {score!.grade}</span>}
      </header>

      {loading && (
        <div className="space-y-3">
          <div className="h-24 w-full animate-pulse rounded-xl bg-elevated" />
          <div className="h-2 w-full animate-pulse rounded bg-elevated" />
          <div className="h-2 w-full animate-pulse rounded bg-elevated" />
        </div>
      )}
      {error && !loading && <p className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">{error}</p>}
      {!loading && !error && !score && (
        <div className="grid place-items-center rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          <div><div className="text-3xl">◎</div><p className="mt-2">Pick a center and press <span className="text-gold">Generate</span>.</p></div>
        </div>
      )}
      {score && !ok && !loading && !error && (
        <div className="grid place-items-center rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          <div><div className="text-3xl">◎</div><p className="mt-2">No land-use data overlaps this catchment. Try another spot.</p></div>
        </div>
      )}
      {ok && !loading && (
        <>
          <div className="flex items-center gap-5">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 120 120" className="-rotate-90">
                <circle cx="60" cy="60" r="52" fill="none" stroke="var(--elevated)" strokeWidth="10" />
                <circle cx="60" cy="60" r="52" fill="none" stroke="var(--gold)" strokeWidth="10" strokeLinecap="round"
                  strokeDasharray={`${(s / 100) * dash} ${dash}`} />
              </svg>
              <div className="absolute inset-0 grid place-items-center">
                <div className="text-center">
                  <div className="font-display text-4xl font-black tabular-nums leading-none">{s}</div>
                  <div className="text-[10px] uppercase tracking-widest text-muted-foreground">/ 100</div>
                </div>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="tod-eyebrow !text-[10px]">Summary</div>
              <p className="mt-1 text-sm leading-snug text-foreground/90">
                {score.grade === "A" && "Strong transit-oriented development, with a good density, land-use mix, and services."}
                {score.grade === "B" && "A solid catchment with room to improve the mix or services."}
                {score.grade === "C" && "A moderate catchment. The land-use mix or service access is limited."}
                {score.grade === "D" && "A weak catchment. Density and services need real improvement."}
                {score.grade === "F" && "Not transit-supportive. The surrounding land use needs rethinking."}
              </p>
            </div>
          </div>
          <ul className="mt-5 space-y-3">
            {score.components.map((c) => (
              <li key={c.key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">{c.label}</span>
                  <span className="tabular-nums text-muted-foreground">{Math.round(c.value)} · {Math.round(c.weight)}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                  <div className="h-full rounded-full bg-gradient-to-r from-accent to-gold"
                    style={{ width: `${Math.max(2, Math.min(100, c.value))}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {score.recommendations.length > 0 && (
            <div className="mt-5 rounded-xl border border-gold/25 bg-gold/5 p-3">
              <div className="tod-eyebrow !text-[10px]">Recommendations</div>
              <ul className="mt-2 space-y-1.5 text-sm text-foreground/90">
                {score.recommendations.map((r, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
