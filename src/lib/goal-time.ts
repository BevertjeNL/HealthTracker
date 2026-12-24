// Pure reference and judgment for a race target time, from the athlete's own runs.
// Prediction = Riegel (T2 = T1 × (D2/D1)^1.06) from the strongest performance of the last 26 weeks.
// Every number is an estimate; below MIN_SAMPLES runs there is no prediction at all.

import { classifyRun, MIN_SAMPLES, type AnalysisRun } from "./run-analysis.ts";

const DAY = 86_400_000;
const RECENT_DAYS = 182;
const BEST_DAYS = 365;
const EFFORT_M: Record<string, number> = { "5k": 5000, "10k": 10000, "15k": 15000, "10 mile": 16093.44, "20k": 20000, "half-marathon": 21097.5 };

export type Performance = { day: string; distanceM: number; timeS: number; race: boolean };
export type TargetProfile = {
  distanceM: number;
  /** null when there are too few recent runs */
  predictedS: number | null;
  basis: Performance | null;
  /** fastest recorded time on this distance in the last 12 months */
  best: { day: string; timeS: number } | null;
  longestKm: number;
  /** the longest run of 8 weeks is short for this distance; the prediction already includes a margin */
  enduranceShort: boolean;
  samples: number;
};

const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" });
const plausible = (distanceM: number, timeS: number) => timeS > 0 && distanceM > 0 && timeS / (distanceM / 1000) >= 170 && timeS / (distanceM / 1000) <= 720;
const sameDistance = (a: number, b: number) => Math.abs(a - b) / b <= 0.02;

function performancesOf(run: AnalysisRun): Performance[] {
  const day = dayFormat.format(run.startDate);
  const race = classifyRun(run) === "race";
  const list: Performance[] = [];
  if (run.distanceM >= 3000 && plausible(run.distanceM, run.movingTimeS)) list.push({ day, distanceM: run.distanceM, timeS: run.movingTimeS, race });
  const efforts = Array.isArray(run.raw.best_efforts) ? run.raw.best_efforts : [];
  for (const value of efforts) {
    if (!value || typeof value !== "object") continue;
    const { name, elapsed_time: time } = value as { name?: unknown; elapsed_time?: unknown };
    const distanceM = typeof name === "string" ? EFFORT_M[name.trim().toLowerCase()] : undefined;
    if (distanceM && typeof time === "number" && plausible(distanceM, time)) list.push({ day, distanceM, timeS: time, race });
  }
  return list;
}

export function buildTargetProfile(runs: AnalysisRun[], distanceM: number, now = new Date()): TargetProfile {
  const within = (days: number) => runs.filter((run) => run.startDate.getTime() <= now.getTime() && run.startDate.getTime() >= now.getTime() - days * DAY);
  const recent = within(RECENT_DAYS).filter((run) => run.distanceM >= 3000 && plausible(run.distanceM, run.movingTimeS));
  const longestKm = within(56).reduce((max, run) => Math.max(max, run.distanceM / 1000), 0);
  const enduranceShort = distanceM >= 20000 ? longestKm < 16 : distanceM >= 10000 ? longestKm < 8 : false;

  let best: TargetProfile["best"] = null;
  for (const item of within(BEST_DAYS).flatMap(performancesOf)) {
    if (!sameDistance(item.distanceM, distanceM)) continue;
    // A slightly longer or shorter run is scaled to the exact distance.
    const timeS = Math.round(item.timeS * (distanceM / item.distanceM));
    if (!best || timeS < best.timeS) best = { day: item.day, timeS };
  }

  let predictedS: number | null = null;
  let basis: Performance | null = null;
  if (recent.length >= MIN_SAMPLES) {
    for (const item of recent.flatMap(performancesOf)) {
      const timeS = item.timeS * (distanceM / item.distanceM) ** 1.06;
      if (predictedS == null || timeS < predictedS) { predictedS = timeS; basis = item; }
    }
    if (predictedS != null) predictedS = Math.round(predictedS * (enduranceShort ? 1.03 : 1));
  }
  return { distanceM, predictedS, basis, best, longestKm, enduranceShort, samples: recent.length };
}

export type TargetLevel = "ruim" | "haalbaar" | "ambitieus" | "te-scherp" | "onbekend";
export type TargetJudgment = { level: TargetLevel; label: string; text: string; suggestedS: number | null };

export const clockText = (seconds: number) => {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};
const roundTo30 = (seconds: number) => Math.round(seconds / 30) * 30;

/** How much faster than today's estimate is reasonable by race day: about 0.4% per week, at most 6%. */
export const reachableGain = (weeks: number) => Math.min(0.06, Math.max(0, weeks) * 0.004);

export function judgeTargetTime(profile: TargetProfile, targetS: number, weeks: number): TargetJudgment {
  if (profile.predictedS == null) return { level: "onbekend", label: "Nog niet te beoordelen", text: `Daarvoor zijn minstens ${MIN_SAMPLES} runs van 3 km of meer in het laatste halfjaar nodig.`, suggestedS: null };
  const predicted = profile.predictedS;
  const gain = reachableGain(weeks);
  const reachable = predicted * (1 - gain);
  const gapPct = Math.round(Math.abs(1 - targetS / predicted) * 100);
  const suggestedS = roundTo30(predicted * (1 - gain / 2));
  const endurance = profile.enduranceShort ? ` Je langste run van de laatste 8 weken is ${profile.longestKm.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km; bouw de lange duurloop op.` : "";
  if (targetS > predicted * 1.05) return { level: "ruim", label: "Voorzichtig doel", text: `${gapPct}% langzamer dan je nu aankunt. Prima om uit te lopen; scherper kan.${endurance}`, suggestedS };
  if (targetS >= predicted * 0.99) return { level: "haalbaar", label: "Goed streefdoel", text: `Past bij je huidige vorm. Houd regelmaat vast en start niet te snel.${endurance}`, suggestedS: null };
  if (targetS >= reachable) return { level: "ambitieus", label: "Ambitieus, wel haalbaar", text: `${gapPct}% sneller dan je nu aankunt. Met ${Math.round(weeks)} weken gerichte training kan dat.${endurance}`, suggestedS: null };
  return { level: "te-scherp", label: "Te scherp voor nu", text: `${gapPct}% sneller dan je nu aankunt, meer dan in ${Math.max(0, Math.round(weeks))} weken realistisch is.${endurance}`, suggestedS };
}
