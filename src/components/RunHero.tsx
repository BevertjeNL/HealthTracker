import { fmtDate, fmtDuration, fmtPace } from "@/lib/format";
import type { HalfTime } from "@/lib/half-time";
import type { RunKind } from "@/lib/run-analysis";
import type { Badge } from "@/lib/run-visual";

type Props = { theme: RunKind | "maybe"; label: string; name: string; date: Date; distanceM: number; movingTimeS: number; paceMinPerKm: number | null; hr: number | null; load: number | null; half: HalfTime | null; badges: Badge[] };

export function RunHero({ theme, label, name, date, distanceM, movingTimeS, paceMinPerKm, hr, load, half, badges }: Props) {
  return <section className={`p-hero ${theme}`} aria-label="Kerncijfers">
    <div className="p-hero-top"><span className="p-hero-kind">{label}</span><span>{fmtDate(date)}</span></div>
    <h1>{name}</h1>
    <p className="p-hero-distance"><strong>{(distanceM / 1000).toFixed(2).replace(".", ",")}</strong> km</p>
    <dl>
      <div><dt>Beweegtijd</dt><dd>{fmtDuration(movingTimeS)}</dd></div>
      <div><dt>Tempo</dt><dd>{fmtPace(paceMinPerKm)}</dd></div>
      <div><dt>Hartslag</dt><dd>{hr ? `${Math.round(hr)} bpm` : "—"}</dd></div>
      <div><dt>Belasting</dt><dd>{load ?? "—"}</dd></div>
    </dl>
    {half && <div className={`p-hero-half${half.method === "splits" ? " real" : ""}`}>
      <div><span>Halve marathon, 21,0975 km</span><strong>{fmtDuration(half.timeS)}</strong><em>{half.method === "splits" ? "✓ echte tijd, uit je kilometertijden" : "geschat"}</em></div>
      <p>{half.note} Op beweegtijd.</p>
    </div>}
    {badges.length > 0 && <ul className="p-hero-badges">{badges.map((badge) => <li key={badge.text}><span aria-hidden="true">{badge.icon}</span>{badge.text}</li>)}</ul>}
  </section>;
}
