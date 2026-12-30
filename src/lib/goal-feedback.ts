import type { activities } from "@/db/schema";
import { daysBetween, goalDate, paceText, finishText, raceTimeS, dateText, planPaces, type PlanDay, type TrainingGoal } from "./goal-plan.ts";
import { detectTimedIntervals } from "./interval-session.ts";
import { classifyRun, parseKmSplits, toAnalysisRun, type RunKind } from "./run-analysis.ts";

/**
 * Pure, rule-based advice after a run, measured against the target time you entered. Uses only what was really
 * run (pace, distance, kilometre splits, laps) and points at the next session in the schedule.
 */

type Activity = typeof activities.$inferSelect;
export type GoalFeedback = { tone: "good" | "warning"; headline: string; points: string[]; next: string };
const MAX_AGE_DAYS = 84;

export function buildGoalFeedback(run: Activity, goal: TrainingGoal, planDays: PlanDay[], now = new Date()): GoalFeedback | null {
  const date = goalDate(run.startDate);
  const age = daysBetween(goalDate(now), date);
  const distanceM = run.distanceM ?? 0;
  const timeS = run.movingTimeS ?? 0;
  if (age < 0 || age > MAX_AGE_DAYS || distanceM < 1000 || timeS < 240) return null;
  const analysis = toAnalysisRun(run);
  const kind: RunKind = classifyRun(analysis);
  const paces = planPaces(goal.distanceM, goal.targetPaceSecPerKm);
  const pace = Math.round(timeS / (distanceM / 1000));
  const distanceKm = distanceM / 1000;
  const raceKm = goal.distanceM / 1000;
  const splits = parseKmSplits(analysis.raw).filter((unit) => !unit.partial);
  // Kilometres at your target pace (up to 5 s/km slower still counts).
  const atTarget = splits.filter((unit) => unit.timeS / (unit.distanceM / 1000) <= paces.race + 5).length;
  const target = `${finishText(raceTimeS(goal))} (${paceText(paces.race)}/km)`;
  const gap = pace - paces.race;
  const points: string[] = [];
  let tone: GoalFeedback["tone"] = "good";
  let headline: string;

  if (kind === "race") {
    const sameDistance = Math.abs(distanceM - goal.distanceM) <= goal.distanceM * 0.04;
    headline = sameDistance ? (gap <= 0 ? "Je liep je doeltempo in een wedstrijd" : `Nog ${gap} s/km te gaan tot je doel`) : "Wedstrijd gelopen";
    if (sameDistance && gap > 0) { tone = "warning"; points.push(`Eindtijd ongeveer ${finishText(gap * raceKm)} boven ${target}.`); }
  } else if (kind === "interval") {
    const session = detectTimedIntervals(analysis.raw);
    if (session) {
      const fast = Math.round(session.fastPaceSec);
      headline = fast <= paces.interval + 5 ? "Snelheid op niveau" : fast <= paces.race ? "Sneller dan je doeltempo" : "De snelle delen bleven achter op je doel";
      points.push(`${session.reps.length} × snel op ${paceText(fast)}/km (doel ${paceText(paces.interval)}).`);
      if (fast > paces.race) { tone = "warning"; points.push("Volgende keer één herhaling minder."); }
      if (session.fadeSec > 8) { tone = "warning"; points.push(`De laatste herhalingen waren ${Math.round(session.fadeSec)} s/km trager dan de eerste: begin rustiger.`); }
    } else if (splits.length >= 3) {
      headline = atTarget >= 2 ? "Kilometers op doeltempo gemaakt" : "Weinig kilometers op doeltempo";
      tone = atTarget >= 2 ? "good" : "warning";
      points.push(`${atTarget} van ${splits.length} kilometers op ${paceText(paces.race + 5)}/km of sneller.`);
    } else {
      headline = "Snelle training geregistreerd";
      points.push("Zet rondes per herhaling op je horloge voor een oordeel.");
    }
  } else if (kind === "long" || distanceKm >= raceKm * 0.65) {
    const tooFast = pace < paces.easyFast - 10 && atTarget < splits.length * 0.6;
    headline = tooFast ? "Lange loop te hard voor een duurtraining" : distanceKm >= raceKm * 0.8 ? "Je uithoudingsvermogen is er" : "Goede stap in afstand";
    if (tooFast) { tone = "warning"; points.push(`Rustig is ${paceText(paces.easyFast)}–${paceText(paces.easySlow)}/km.`); }
  } else {
    const tooFast = pace < paces.easyFast - 10;
    headline = tooFast ? "Rustige loop te snel" : "Rustig gelopen, zoals bedoeld";
    if (tooFast) tone = "warning";
    if (tooFast) points.push(`Rustig is ${paceText(paces.easyFast)}–${paceText(paces.easySlow)}/km.`);
  }

  const session = planDays.find((day) => day.date > date && day.date >= goalDate(now) && day.tone !== "rest" && day.status === "planned");
  const next = session ? `Volgende: ${dateText(session.date)} · ${session.title}` : "Geen training meer tot de wedstrijd.";
  return { tone, headline, points, next };
}
