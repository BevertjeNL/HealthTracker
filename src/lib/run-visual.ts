// Pure berekeningen voor de beelden op de runpagina: staafjes per kilometer, hartslagzones en badges.
import { formatPaceSec, type PaceUnit } from "./run-analysis.ts";

export type KmBar = { label: string; paceSec: number; pace: string; hr: number | null; heightPct: number; tone: "fast" | "steady" | "slow"; partial: boolean };

const paceOf = (unit: PaceUnit) => unit.timeS / (unit.distanceM / 1000);
// Minstens zoveel verschil tussen de laagste en hoogste staaf, zodat een vlakke run er ook vlak uitziet.
const MIN_SPREAD_SEC = 40;
const STEADY_SEC = 7;

/** Bar height for a pace; the target pace (if any) is part of the scale so its line always fits. */
function kmScale(units: PaceUnit[], targetSec: number | null) {
  const paces = units.filter((unit) => unit.distanceM >= 300 && unit.timeS > 0).map(paceOf);
  if (targetSec != null) paces.push(targetSec);
  const slowest = Math.max(...paces);
  const spread = Math.max(MIN_SPREAD_SEC, slowest - Math.min(...paces));
  return (paceSec: number) => Math.round(35 + 65 * ((slowest - paceSec) / spread));
}

/** Where the dashed target-pace line sits, in the same percentages as the bars. */
export const targetLinePct = (units: PaceUnit[], targetSec: number) => kmScale(units, targetSec)(targetSec);

export function buildKmBars(units: PaceUnit[], targetSec: number | null = null): KmBar[] {
  // Een restje van een paar honderd meter geeft een onbetrouwbaar tempo.
  const list = units.filter((unit) => unit.distanceM >= 300 && unit.timeS > 0);
  const full = list.filter((unit) => !unit.partial);
  if (full.length < 3) return [];
  const average = full.reduce((sum, unit) => sum + unit.timeS, 0) / (full.reduce((sum, unit) => sum + unit.distanceM, 0) / 1000);
  const height = kmScale(units, targetSec);
  return list.map((unit) => {
    const paceSec = paceOf(unit);
    const delta = paceSec - average;
    return { label: unit.label, paceSec, pace: formatPaceSec(paceSec), hr: unit.hr, heightPct: height(paceSec), tone: delta <= -STEADY_SEC ? "fast" : delta >= STEADY_SEC ? "slow" : "steady", partial: unit.partial };
  });
}

export type HrZone = { zone: 1 | 2 | 3 | 4 | 5; label: string; timeS: number; pct: number };
const ZONES = [{ from: 0, label: "Herstel" }, { from: 0.6, label: "Rustig" }, { from: 0.7, label: "Duur" }, { from: 0.8, label: "Drempel" }, { from: 0.9, label: "Maximaal" }];

// Op basis van de gemiddelde hartslag per kilometer, als deel van de hoogste ooit gemeten hartslag.
export function buildHrZones(units: PaceUnit[], maxHr: number | null): HrZone[] {
  const list = units.filter((unit) => unit.hr != null && unit.timeS > 0);
  if (!maxHr || list.length < 3) return [];
  const seconds = ZONES.map(() => 0);
  for (const unit of list) {
    const share = unit.hr! / maxHr;
    const index = ZONES.reduce((found, zone, i) => (share >= zone.from ? i : found), 0);
    seconds[index] += unit.timeS;
  }
  const total = seconds.reduce((sum, value) => sum + value, 0);
  return ZONES.map((zone, i) => ({ zone: (i + 1) as HrZone["zone"], label: zone.label, timeS: seconds[i], pct: Math.round((seconds[i] / total) * 100) })).filter((zone) => zone.timeS > 0);
}

export type Badge = { icon: string; text: string };
type RunLike = { id: number; distanceM: number | null; startDate: Date; elevationGainM?: number | null };

const km = (meters: number) => (meters / 1000).toFixed(1).replace(".", ",");

export function buildRunBadges(run: RunLike, all: RunLike[], bars: KmBar[]): Badge[] {
  const badges: Badge[] = [];
  const distance = run.distanceM ?? 0;
  // Alleen vergelijken met wat er tot en met deze run gelopen was.
  const earlier = all.filter((item) => item.id !== run.id && item.startDate <= run.startDate && (item.distanceM ?? 0) > 0);
  if (earlier.length >= 3) {
    const recent = earlier.filter((item) => item.startDate.getTime() >= run.startDate.getTime() - 90 * 86_400_000);
    if (earlier.every((item) => item.distanceM! < distance)) badges.push({ icon: "🏆", text: "Je langste run tot dan toe" });
    else if (recent.length >= 3 && recent.every((item) => item.distanceM! < distance)) badges.push({ icon: "📏", text: "Langste in 90 dagen" });
  }
  const full = bars.filter((bar) => !bar.partial);
  if (full.length >= 4) {
    const fastest = full.reduce((best, bar) => (bar.paceSec < best.paceSec ? bar : best));
    badges.push({ icon: "⚡", text: `Snelste km: ${fastest.label} in ${fastest.pace}` });
    const half = Math.floor(full.length / 2);
    const mean = (list: KmBar[]) => list.reduce((sum, bar) => sum + bar.paceSec, 0) / list.length;
    if (mean(full.slice(-half)) <= mean(full.slice(0, half)) - 3) badges.push({ icon: "📈", text: "Tweede helft sneller" });
    if (full[full.length - 1] === fastest) badges.push({ icon: "🚀", text: "Snelst op het eind" });
  }
  if ((run.elevationGainM ?? 0) >= 80) badges.push({ icon: "⛰️", text: `${Math.round(run.elevationGainM!)} m omhoog` });
  if (distance >= 21_097.5) badges.push({ icon: "🎽", text: `Halve marathon gehaald: ${km(distance)} km` });
  return badges.slice(0, 4);
}
