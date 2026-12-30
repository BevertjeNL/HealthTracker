import type { activities, healthMetrics, trainingGoals } from "@/db/schema";
import { buildCoachToday, buildPostRunCoach, postRunPlanWarning } from "./coach.ts";
import { buildGoalPlan, goalDate, upcomingRaces } from "./goal-plan.ts";
import { buildTrainingHealth } from "./training-health.ts";

/**
 * The one place that turns saved data into the schedule, so the dashboard, the calendar and the run page can never
 * disagree: same earliest upcoming race, same recovery, load, sleep and body signals.
 */
export function buildActivePlan(savedGoals: Array<typeof trainingGoals.$inferSelect>, runs: Array<typeof activities.$inferSelect>, health: Array<typeof healthMetrics.$inferSelect>, now = new Date()) {
  const coach = buildCoachToday(runs, health, now);
  const body = buildTrainingHealth(runs, health, now);
  const last = coach.lastRun;
  const review = last ? buildPostRunCoach(last, runs, health) : null;
  const races = upcomingRaces(savedGoals, goalDate(now));
  const goal = races[0] ?? null;
  const plan = goal ? buildGoalPlan(goal, runs, { recoveryScore: coach.recovery.score, loadChangePct: coach.load.changePct, sleepConcern: coach.sleep.concern, bodyAlert: body.alert.level, generalAdvice: coach.advice, lastRunWarning: last && review ? postRunPlanWarning(review, last.startDate) : null }, now) : null;
  const planDays = plan ? [...plan.weeks.flatMap((week) => week.days), plan.raceDay] : [];
  return { coach, body, review, races, goal, plan, planDays };
}
