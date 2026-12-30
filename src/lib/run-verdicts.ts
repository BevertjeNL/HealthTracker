import { finishText, paceText, planPaces, raceTimeS, raceTitle, type TrainingGoal } from "./goal-plan.ts";
import type { HalfTime } from "./half-time.ts";
import type { PacingAnalysis, PaceUnit, RunKind } from "./run-analysis.ts";

/** Pure traffic-light reading of one run: every figure gets good / let op / niet goed and one conclusion. */
export type Status = "good" | "warn" | "bad";
export const STATUS_LABEL: Record<Status, string> = { good: "Goed", warn: "Let op", bad: "Niet goed" };
export type Verdict = { key: "tempo" | "halve" | "hartslag" | "verdeling" | "afstand" | "belasting"; label: string; value: string; status: Status; conclusion: string; advice?: string };
export type RunVerdicts = { status: Status; headline: string; target: string | null; items: Verdict[]; advice: string[] };
type Input = {
  kind: RunKind; distanceM: number; movingTimeS: number; hr: number | null; maxHr: number | null; load: number | null; recentLoads: number[];
  units: PaceUnit[]; pacing: PacingAnalysis | null; half: HalfTime | null; goal: (TrainingGoal & { name: string | null }) | null;
};

const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; };

export function buildRunVerdicts(input: Input): RunVerdicts | null {
  const { kind, distanceM, movingTimeS, hr, maxHr, load, recentLoads, units, pacing, half, goal } = input;
  if (distanceM < 1000 || movingTimeS < 240) return null;
  const items: Verdict[] = [];
  const add = (item: Verdict) => items.push(item);
  const pace = Math.round(movingTimeS / (distanceM / 1000));
  const training = kind === "easy" || kind === "long";
  const paces = goal ? planPaces(goal.distanceM, goal.targetPaceSecPerKm) : null;

  if (goal && paces) {
    const value = `${paceText(pace)}/km`;
    if (kind === "race") {
      const gap = pace - paces.race;
      add({ key: "tempo", label: "Tempo", value, status: gap <= 0 ? "good" : gap <= 10 ? "warn" : "bad", conclusion: gap <= 0 ? "Op of onder je streeftempo." : `${gap} s/km boven je streeftempo.`, advice: gap > 0 ? `Train het streeftempo ${paceText(paces.race)}/km in blokken.` : undefined });
    } else if (kind === "interval") {
      const fast = units.filter((unit) => !unit.partial && unit.timeS / (unit.distanceM / 1000) <= paces.race + 5).length;
      add({ key: "tempo", label: "Snelle kilometers", value: `${fast} km`, status: fast >= 2 ? "good" : "warn", conclusion: fast >= 2 ? "Op of rond je streeftempo gelopen." : "Weinig werk op streeftempo.", advice: fast >= 2 ? undefined : `Loop de snelle delen rond ${paceText(paces.interval)}/km.` });
    } else {
      const fast = paces.easyFast - pace;
      add({ key: "tempo", label: "Tempo", value, status: fast <= 10 ? "good" : fast <= 25 ? "warn" : "bad", conclusion: fast <= 10 ? "Rustig genoeg voor een duurtraining." : `${fast} s/km te snel voor een duurtraining.`, advice: fast <= 10 ? undefined : `Houd duurlopen op ${paceText(paces.easyFast)}–${paceText(paces.easySlow)}/km.` });
    }
  }

  if (goal && half && goal.distanceM > 20_000) {
    const diff = Math.round(half.timeS - raceTimeS(goal));
    const share = diff / raceTimeS(goal);
    const status: Status = diff <= 0 ? "good" : training ? (share <= 0.12 ? "good" : "warn") : share <= 0.03 ? "warn" : "bad";
    add({ key: "halve", label: half.method === "splits" ? "Halve (echt)" : "Halve (geschat)", value: finishText(half.timeS), status, conclusion: diff <= 0 ? `${finishText(-diff)} onder je doeltijd.` : training && status === "good" ? `${finishText(diff)} boven je doel: normaal voor een training.` : `${finishText(diff)} boven je doeltijd.` });
  }

  if (hr != null && maxHr != null && maxHr >= 150) {
    const share = hr / maxHr;
    const pct = Math.round(share * 100);
    const status: Status = training ? (share <= 0.8 ? "good" : share <= 0.87 ? "warn" : "bad") : share <= 0.92 ? "good" : "warn";
    add({ key: "hartslag", label: "Hartslag", value: `${Math.round(hr)} bpm`, status, conclusion: status === "good" ? `${pct}% van je maximum: past bij deze training.` : `${pct}% van je maximum: ${training ? "te zwaar voor rustig." : "heel hoog."}`, advice: status === "good" ? undefined : training ? "Loop op hartslag: onder 80% van je maximum." : "Plan na deze inspanning twee rustige dagen." });
  }

  if (pacing) {
    const diff = Math.round(pacing.splitDiffSec);
    const status: Status = diff <= 3 ? "good" : diff <= 12 ? "warn" : "bad";
    add({ key: "verdeling", label: "Tempoverdeling", value: diff <= -1 ? `${-diff} s sneller` : diff >= 1 ? `${diff} s trager` : "gelijk", status, conclusion: status === "good" ? "Tweede helft minstens zo sterk." : "Je zakte weg in de tweede helft.", advice: status === "good" ? undefined : "Start de eerste kilometers 5–10 s/km rustiger." });
  }

  if (goal && (kind === "long" || distanceM >= goal.distanceM * 0.65)) {
    const share = distanceM / goal.distanceM;
    add({ key: "afstand", label: "Uithouding", value: `${Math.round(share * 100)}%`, status: share >= 0.8 ? "good" : share >= 0.6 ? "warn" : "bad", conclusion: share >= 0.8 ? "Genoeg voor je wedstrijdafstand." : "Nog onder je wedstrijdafstand.", advice: share >= 0.8 ? undefined : "Verleng je lange loop met 1–2 km per week." });
  }

  if (load != null && recentLoads.length >= 3) {
    const ratio = load / Math.max(1, median(recentLoads));
    const status: Status = ratio <= 1.5 ? "good" : ratio <= 2.2 ? "warn" : "bad";
    add({ key: "belasting", label: "Belasting", value: String(Math.round(load)), status, conclusion: status === "good" ? "Normaal voor jou." : `${ratio.toFixed(1).replace(".", ",")}× zo zwaar als je gewone run.`, advice: status === "good" ? undefined : "Neem twee rustige dagen voor de volgende snelle training." });
  }

  if (!items.length) return null;
  const bad = items.filter((item) => item.status === "bad").length, warn = items.filter((item) => item.status === "warn").length;
  const status: Status = bad ? "bad" : warn > 1 ? "warn" : "good";
  const headline = bad ? "Hier valt echt wat te winnen" : warn > 1 ? "Redelijk, met aandachtspunten" : warn ? "Goede run, één aandachtspunt" : "Goede run";
  const advice = [...new Set([...items].sort((a, b) => (a.status === "bad" ? 0 : a.status === "warn" ? 1 : 2) - (b.status === "bad" ? 0 : b.status === "warn" ? 1 : 2)).flatMap((item) => (item.advice ? [item.advice] : [])))].slice(0, 2);
  return { status, headline, target: goal ? `${raceTitle(goal)} · doel ${finishText(raceTimeS(goal))} (${paceText(goal.targetPaceSecPerKm)}/km)` : null, items, advice };
}
