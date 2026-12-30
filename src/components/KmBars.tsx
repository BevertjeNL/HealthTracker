import type { HrZone, KmBar } from "@/lib/run-visual";

export type KmTarget = { pct: number; paceSec: number; pace: string; name: string; /** Only a race or fast session is judged against the line. */ judge: boolean };

export function KmBars({ bars, zones, target = null }: { bars: KmBar[]; zones: HrZone[]; target?: KmTarget | null }) {
  if (!bars.length) return null;
  const dense = bars.length > 14;
  const onTarget = target ? bars.filter((bar) => !bar.partial && bar.paceSec <= target.paceSec + 1).length : 0;
  const full = bars.filter((bar) => !bar.partial).length;
  return <section className="p-kmcard" aria-labelledby="km-title">
    <div className="p-kmcard-head"><h2 id="km-title">Kilometer voor kilometer</h2>
      <ul><li className="fast">sneller</li><li className="steady">rond gemiddeld</li><li className="slow">rustiger</li></ul>
    </div>
    {target && <p className={`p-kmtarget-note ${!target.judge ? "info" : onTarget >= full / 2 ? "good" : onTarget > 0 ? "warn" : "bad"}`}><i aria-hidden="true" />Streeftempo {target.pace}/km ({target.name}): <b>{onTarget} van {full} km</b> op of sneller{target.judge ? "" : " · bij een duurloop hoeft dat niet"}</p>}
    <ol className={`p-kmbars${dense ? " dense" : ""}`}>{bars.map((bar, index) => <li key={bar.label} className={bar.tone} title={`km ${bar.label}: ${bar.pace} /km${bar.hr ? `, ${Math.round(bar.hr)} bpm` : ""}`}>
      <span className="p-kmbar-pace">{bar.pace}</span>
      <span className="p-kmbar-track"><i style={{ height: `${bar.heightPct}%` }} />{target && <b className="p-kmtarget" style={{ bottom: `${target.pct}%` }} />}</span>
      <span className="p-kmbar-label">{!dense || index === 0 || (index + 1) % 5 === 0 ? bar.label : ""}</span>
    </li>)}</ol>
    {zones.length > 0 && <div className="p-zones"><h3>Hartslagzones</h3>
      <div className="p-zonebar" role="img" aria-label={zones.map((zone) => `${zone.label} ${zone.pct}%`).join(", ")}>{zones.map((zone) => <i key={zone.zone} className={`z${zone.zone}`} style={{ flexGrow: zone.timeS }} />)}</div>
      <ul>{zones.map((zone) => <li key={zone.zone} className={`z${zone.zone}`}><b>{zone.pct}%</b> Z{zone.zone} {zone.label}</li>)}</ul>
    </div>}
  </section>;
}
