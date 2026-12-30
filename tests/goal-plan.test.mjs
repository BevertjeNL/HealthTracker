import assert from "node:assert/strict";
import test from "node:test";
import { addDays, buildGoalPlan, daysBetween, finishText, parseGoalInput, preparationWeeks, upcomingRaces } from "../src/lib/goal-plan.ts";

const now = new Date("2026-10-07T12:00:00Z");
const goal = { distanceM: 21097, raceDate: "2026-11-04", targetPaceSecPerKm: 320, name: null };
const context = { recoveryScore: 75, loadChangePct: 4, generalAdvice: { label: "Rustige duurloop past vandaag", detail: "30–45 min rustig", coach: "Je normale ritme geeft ruimte." } };
const runs = Array.from({ length: 18 }, (_, index) => ({ startDate: new Date(now.getTime() - (index * 2 + 1) * 86_400_000), distanceM: index % 6 === 0 ? 16000 : 7000, movingTimeS: 2700, avgPaceMinPerKm: 6, name: "Training" }));

test("validates a goal and computes the user's half-marathon target time", () => {
  const parsed = parseGoalInput("21097", "2026-11-04", 6752, "2026-10-07");
  assert.deepEqual(parsed.goal, { ...goal, targetTimeS: 6752 });
  assert.equal(finishText(320 * 21.097), "1:52:31");
  assert.ok(parseGoalInput("21097", "2026-02-30", 6752, "2026-01-01").error);
  assert.ok(parseGoalInput("21097", "2026-11-04", null, "2026-10-07").error);
  assert.ok(parseGoalInput("42195", "2026-11-04", 6752, "2026-10-07").error);
});

test("a four-week goal has specific sessions, a shorter final long run and race-day pacing", () => {
  const plan = buildGoalPlan(goal, runs, context, now);
  assert.equal(plan.daysUntilRace, 28);
  assert.equal(plan.level, "gericht voorbereiden");
  assert.equal(plan.weeks.length, 4);
  const days = plan.weeks.flatMap((week) => week.days);
  const longRuns = days.filter((day) => day.tone === "long");
  assert.equal(longRuns.length, 3);
  assert.equal(longRuns.at(-1).km, 14);
  assert.equal(plan.weeks.at(-1).days.some((day) => day.tone === "long"), false);
  assert.deepEqual(days.filter((day) => day.tone === "quality").map((day) => day.title), ["Drempeltraining", "Intervaltraining (snelheid)", "Wedstrijdtempo", "Aanscherpen op wedstrijdtempo"]);
  assert.equal(plan.raceDay.date, "2026-11-04");
  assert.match(plan.raceDay.detail, /5:20/);
});

test("speed sessions follow the race pace, not the slow pace of a long training run", () => {
  const slowLong = { startDate: new Date(now.getTime() - 86_400_000), distanceM: 24000, movingTimeS: 8400, avgPaceMinPerKm: 5.83, name: "Duurloop" };
  const plan = buildGoalPlan(goal, [...runs, slowLong], context, now);
  assert.deepEqual(plan.paces, { race: 320, interval: 305, threshold: 315, easyFast: 360, easySlow: 390 });
  const days = plan.weeks.flatMap((week) => week.days);
  assert.match(days.find((day) => day.title === "Intervaltraining (snelheid)").detail, /6 × 1 km op 5:05\/km/);
  assert.match(days.find((day) => day.title === "Wedstrijdtempo").detail, /3 × 3 km op 5:20\/km/);
  assert.equal(days.some((day) => day.title.startsWith("Soepel tempo")), false);
});

test("a limited running base does not prescribe goal-pace intervals or a large long-run jump", () => {
  const sparse = [{ startDate: addDays("2026-10-07", -2) + "T12:00:00Z", distanceM: 5000 }, { startDate: addDays("2026-10-07", -12) + "T12:00:00Z", distanceM: 5000 }].map((run) => ({ ...run, startDate: new Date(run.startDate), movingTimeS: 1800, avgPaceMinPerKm: 6, name: "Run" }));
  const plan = buildGoalPlan(goal, sparse, context, now);
  assert.equal(plan.level, "basis opbouwen");
  assert.equal(plan.weeks.flatMap((week) => week.days).some((day) => day.tone === "quality" && day.detail.includes("5:20")), false);
  assert.match(plan.weeks.flatMap((week) => week.days).find((day) => day.tone === "long").detail, /6 km/);
});

test("a completed half marathon earns controlled weekly tempo work even with low run frequency", () => {
  const tuesday = new Date("2026-10-06T12:00:00Z");
  const sparseButExperienced = [
    { startDate: new Date("2026-10-04T10:00:00Z"), distanceM: 21100, movingTimeS: 6840, avgPaceMinPerKm: 5.4, name: "Halve marathon" },
    { startDate: new Date("2026-09-25T10:00:00Z"), distanceM: 11000, movingTimeS: 3600, avgPaceMinPerKm: 5.45, name: "Training" },
    { startDate: new Date("2026-09-15T10:00:00Z"), distanceM: 9000, movingTimeS: 3100, avgPaceMinPerKm: 5.7, name: "Training" },
    { startDate: new Date("2026-09-05T10:00:00Z"), distanceM: 9000, movingTimeS: 3300, avgPaceMinPerKm: 5.9, name: "Training" },
  ];
  const plan = buildGoalPlan(goal, sparseButExperienced, context, tuesday);
  const days = plan.weeks.flatMap((week) => week.days);
  assert.equal(plan.level, "gericht voorbereiden");
  assert.match(plan.today.label, /Soepel tempo na je wedstrijd/);
  assert.match(days.find((day) => day.tone === "long").detail, /13,5 km/);
  assert.match(days.find((day) => day.title === "Rustige duurloop (mag vervallen)").detail, /Sla over/);
});

test("a newly imported distance run changes the generated plan", () => {
  const shortRuns = [2, 12].map((daysAgo) => ({ startDate: new Date(now.getTime() - daysAgo * 86_400_000), distanceM: 5000, movingTimeS: 1800, avgPaceMinPerKm: 6, name: "Training" }));
  const fullRun = { startDate: new Date(now.getTime() - 86400000), distanceM: 21097, movingTimeS: 6900, avgPaceMinPerKm: 5.45, name: "Halve marathon" };
  const before = buildGoalPlan(goal, shortRuns, context, now);
  const after = buildGoalPlan(goal, [...shortRuns, fullRun], context, now);
  assert.equal(before.level, "basis opbouwen");
  assert.equal(after.level, "gericht voorbereiden");
  assert.equal(before.weeks.flatMap((week) => week.days).some((day) => day.tone === "quality"), false);
  assert.equal(after.weeks.flatMap((week) => week.days).some((day) => day.tone === "quality"), true);
});

test("low recovery replaces today's quality session with rest", () => {
  const tuesday = new Date("2026-10-13T12:00:00Z");
  const plan = buildGoalPlan(goal, runs, { ...context, recoveryScore: 40 }, tuesday);
  assert.match(plan.today.label, /Herstel/);
  assert.equal(plan.weeks[0].days[0].status, "adjusted");
  assert.equal(plan.weeks[0].days[0].tone, "rest");
});

test("a fresh sleep concern postpones today's quality session", () => {
  const tuesday = new Date("2026-10-13T12:00:00Z");
  const plan = buildGoalPlan(goal, runs, { ...context, sleepConcern: true }, tuesday);
  assert.equal(plan.today.label, "Herstel krijgt voorrang");
  assert.match(plan.today.coach, /slaap/);
  assert.equal(plan.weeks[0].days[0].status, "adjusted");
});

test("recent split deterioration postpones a hard session even when recovery score is normal", () => {
  const tuesday = new Date("2026-10-13T12:00:00Z");
  const plan = buildGoalPlan(goal, runs, { ...context, lastRunWarning: { at: new Date("2026-10-12T08:00:00Z"), reason: "Tempoverlies in de tweede helft." } }, tuesday);
  assert.equal(plan.today.label, "Herstel krijgt voorrang");
  assert.match(plan.today.coach, /Tempoverlies/);
  assert.equal(plan.weeks[0].days[0].status, "adjusted");
});

test("recent pacing deterioration changes the goal assessment after the immediate rest window", () => {
  const tuesday = new Date("2026-10-13T12:00:00Z");
  const plan = buildGoalPlan(goal, runs, { ...context, lastRunWarning: { at: new Date("2026-10-09T08:00:00Z"), reason: "Tempoverlies in de tweede helft." } }, tuesday);
  assert.match(plan.assessment, /bewust rustig/);
  assert.match(plan.evidence.join(" "), /Tempoverlies/);
});

test("a Strava run today is recorded without claiming the prescribed workout was completed", () => {
  const runToday = { startDate: now, distanceM: 6500, movingTimeS: 2100, avgPaceMinPerKm: 5.4, name: "Loop" };
  const plan = buildGoalPlan(goal, [...runs, runToday], context, now);
  assert.equal(plan.weeks[0].days[0].status, "extra-run");
  assert.equal(plan.today.label, "Vandaag herstellen");
});

test("a future-dated Strava run cannot mark a planned session as completed", () => {
  const future = { startDate: new Date("2026-10-08T08:00:00Z"), distanceM: 6500, movingTimeS: 2100, avgPaceMinPerKm: 5.4, name: "Loop" };
  const plan = buildGoalPlan(goal, [...runs, future], context, now);
  const tomorrow = plan.weeks.flatMap((week) => week.days).find((day) => day.date === "2026-10-08");
  assert.equal(tomorrow.actualKm, null);
  assert.notEqual(tomorrow.status, "run-recorded");
});

test("calendar arithmetic stays correct across the Amsterdam daylight-saving change", () => {
  assert.equal(daysBetween("2026-11-04", "2026-10-07"), 28);
  assert.equal(addDays("2026-10-24", 2), "2026-10-26");
});

test("the earliest upcoming race leads and a past race drops out", () => {
  const races = [
    { id: 1, raceDate: "2026-10-01", distanceM: 5000, targetPaceSecPerKm: 300 },
    { id: 3, raceDate: "2026-12-01", distanceM: 21097, targetPaceSecPerKm: 340 },
    { id: 2, raceDate: "2026-11-01", distanceM: 10000, targetPaceSecPerKm: 320 },
  ];
  assert.deepEqual(upcomingRaces(races, "2026-10-07").map((race) => race.id), [2, 3]);
  assert.deepEqual(upcomingRaces(races, "2026-11-02").map((race) => race.id), [3]);
});

test("a distant race waits for its preparation window instead of prescribing race sessions", () => {
  const distant = { ...goal, raceDate: "2027-04-18" };
  const plan = buildGoalPlan(distant, runs, context, now);
  assert.equal(plan.phase, "aanloop");
  assert.equal(plan.preparationStart, addDays(distant.raceDate, -plan.preparationWeeks * 7));
  assert.equal(plan.weeks.length, 0);
  assert.equal(plan.nextSession, null);
  assert.match(plan.today.label, /Nog geen wedstrijdschema/);
  const start = new Date(`${plan.preparationStart}T12:00:00Z`);
  const active = buildGoalPlan(distant, runs, context, start);
  assert.equal(active.phase, "voorbereiding");
  assert.ok(active.weeks.length > 0);
});

test("a thin running base gets more preparation time than a ready athlete", () => {
  assert.equal(preparationWeeks(21097, 17, 3), 12);
  assert.equal(preparationWeeks(21097, 4, null), 16);
  assert.equal(preparationWeeks(5000, 4, 3), 6);
  assert.equal(preparationWeeks(10000, 3, 1), 12);
});

test("race day gives a pace plan from the goal pace with a controlled push at the end", () => {
  const plan = buildGoalPlan(goal, runs, context, now);
  assert.match(plan.raceDay.detail, /Km 1–5: 5:23–5:25\/km/);
  assert.match(plan.raceDay.detail, /Km 6–17: 5:20\/km/);
  assert.match(plan.raceDay.detail, /Vanaf km 18: 5:15–5:20\/km/);
});

test("race name is optional, trimmed, cleaned and length limited", () => {
  assert.equal(parseGoalInput("21097", "2026-11-04", 6752, "2026-10-07").goal.name, null);
  assert.equal(parseGoalInput("21097", "2026-11-04", 6752, "2026-10-07", "  NN   Zandvoort\n Halve ").goal.name, "NN Zandvoort Halve");
  assert.equal(parseGoalInput("21097", "2026-11-04", 6752, "2026-10-07", "   ").goal.name, null);
  assert.ok(parseGoalInput("21097", "2026-11-04", 6752, "2026-10-07", "x".repeat(61)).error);
});

const runOn = (date, distanceM, name = "Loop") => ({ startDate: new Date(`${date}T10:00:00Z`), distanceM, movingTimeS: distanceM / 1000 * 360, avgPaceMinPerKm: 6, name });
const history = ["2026-09-06", "2026-09-13", "2026-09-20", "2026-09-27"].map((date) => runOn(date, 16000));
const planned = (plan, date) => plan.weeks.flatMap((week) => week.days).find((day) => day.date === date);

test("two run days in a row move the long run and replace the easy run that follows", () => {
  const saturday = new Date("2026-10-10T20:00:00Z");
  const before = buildGoalPlan(goal, history, context, saturday);
  assert.equal(planned(before, "2026-10-11").tone, "long");
  const after = buildGoalPlan(goal, [...history, runOn("2026-10-09", 10000), runOn("2026-10-10", 7000)], context, saturday);
  assert.equal(planned(after, "2026-10-11").tone, "rest");
  assert.equal(planned(after, "2026-10-12").tone, "long");
  assert.match(planned(after, "2026-10-12").note, /twee dagen achter elkaar/);
  assert.equal(planned(after, "2026-10-13").tone, "rest");
});

test("a long run or fast session that was already run is not asked again", () => {
  const saturday = new Date("2026-10-10T20:00:00Z");
  const long = buildGoalPlan(goal, [...history, runOn("2026-10-09", 18000)], context, saturday);
  assert.match(planned(long, "2026-10-11").note, /al gelopen/);
  const monday = new Date("2026-10-12T20:00:00Z");
  const fast = buildGoalPlan(goal, [...history, runOn("2026-10-12", 8000, "Interval 6x800")], context, monday);
  assert.match(planned(fast, "2026-10-13").note, /al gedaan/);
});
