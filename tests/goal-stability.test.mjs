import assert from "node:assert/strict";
import test from "node:test";
import { buildCoachToday } from "../src/lib/coach.ts";
import { buildGoalFeedback } from "../src/lib/goal-feedback.ts";
import { addDays, buildGoalPlan, goalDate, planPaces } from "../src/lib/goal-plan.ts";
import { buildNextRun } from "../src/lib/next-run.ts";

// Seeded, so a failure can be repeated exactly.
let seed = 7;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (items) => items[Math.floor(random() * items.length)];
const broken = /NaN|undefined|null|Infinity|(^|\s)-\d/;
const now = new Date("2026-12-30T12:00:00Z");

function randomRun(id) {
  const distanceM = pick([0, 400, 3000, 5000, 8000, 11000, 16000, 21100, 24000]);
  const movingTimeS = pick([0, Math.round(distanceM / 1000 * (260 + random() * 200))]);
  return { id, stravaId: String(id), name: pick(["", "Duurloop", "Interval 6x800", "Halve marathon", "Loop"]), type: "Run", startDate: new Date(now.getTime() - random() * 100 * 86_400_000), distanceM, movingTimeS, elapsedTimeS: movingTimeS, elevationGainM: 0, avgHeartRate: pick([null, 140]), maxHeartRate: pick([null, 175]), avgPaceMinPerKm: pick([null, distanceM && movingTimeS ? movingTimeS / 60 / (distanceM / 1000) : null]), avgCadence: null, sufferScore: null, kindOverride: pick([null, null, "race", "interval", "long", "easy"]), raw: pick([{}, { workout_type: 1 }, { laps: "kapot" }, { splits_metric: [{ distance: 1000, moving_time: 320, split: 1 }, { distance: 1000, moving_time: 0 }] }]), createdAt: now };
}

test("500 random situations: the schedule, the next run and the advice never break", () => {
  for (let round = 0; round < 500; round++) {
    const distanceM = pick([5000, 10000, 21097]);
    const daysAway = pick([0, 1, 5, 8, 20, 29, 90, 365]);
    const pace = 180 + Math.floor(random() * 720);
    const goal = { distanceM, raceDate: addDays(goalDate(now), daysAway), targetPaceSecPerKm: pace, targetTimeS: pick([null, Math.round(pace * distanceM / 1000)]), name: null };
    const runs = Array.from({ length: Math.floor(random() * 30) }, (_, index) => randomRun(index + 1)).sort((a, b) => b.startDate - a.startDate);
    const bodyAlert = pick(["ok", "let-op", "stop"]);
    const context = { recoveryScore: pick([null, 30, 90]), loadChangePct: pick([null, -40, 60]), sleepConcern: pick([true, false]), bodyAlert, generalAdvice: { label: "x", detail: "x", coach: "x" } };
    const plan = buildGoalPlan(goal, runs, context, now);
    const days = plan.weeks.flatMap((week) => week.days);
    assert.equal(days.length, daysAway, `round ${round}: every day until the race`);
    assert.equal(plan.raceDay.date, goal.raceDate);
    for (const day of [...days, plan.raceDay]) {
      assert.ok(day.title && day.detail, `round ${round}`);
      assert.doesNotMatch(`${day.title} ${day.detail}`, broken, `round ${round}: ${day.detail}`);
      if (day.km != null) assert.ok(day.km > 0 && day.km <= 25, `round ${round}: ${day.km} km`);
    }
    if (bodyAlert !== "ok") assert.ok(days.slice(0, 2).every((day) => day.status !== "planned" || (day.tone !== "quality" && day.tone !== "long")), `round ${round}: no heavy day on a body alert`);
    const planDays = [...days, plan.raceDay];
    const next = buildNextRun({ runs, coach: buildCoachToday(runs, [], now), body: { alertLevel: bodyAlert, alertSignals: [], hrvDeltaPct: null, rhrDeltaPct: null }, planDays });
    assert.doesNotMatch(`${next.title} ${next.detail} ${next.basis.join(" ")}`, broken, `round ${round}`);
    if (next.source === "schema") assert.equal(planDays.find((day) => day.date === next.date).title, next.title, `round ${round}: dashboard equals schedule`);
    for (const run of runs.slice(0, 3)) {
      const feedback = buildGoalFeedback(run, goal, planDays, now);
      if (feedback) assert.doesNotMatch([feedback.headline, ...feedback.points, feedback.next].join(" "), broken, `round ${round}`);
    }
  }
});

test("every pace follows the entered target time", () => {
  const goal = { distanceM: 21097, raceDate: "2027-04-11", targetPaceSecPerKm: 307, targetTimeS: 6480, name: null };
  const plan = buildGoalPlan(goal, [], { recoveryScore: null, loadChangePct: null, generalAdvice: { label: "x", detail: "x", coach: "x" } }, now);
  assert.deepEqual(plan.paces, planPaces(21097, 307));
  assert.match(plan.raceDay.detail, /5:07/);
  assert.ok(plan.weeks.length > 12, "the schedule runs all the way to a race months away");
});

test("advice after a run compares it with the target", () => {
  const goal = { distanceM: 21097, raceDate: "2027-01-24", targetPaceSecPerKm: 313, targetTimeS: 6600, name: null };
  const run = (extra) => ({ ...randomRun(1), name: "Loop", kindOverride: "easy", startDate: new Date("2026-12-29T10:00:00Z"), distanceM: 8000, movingTimeS: 2400, raw: {}, ...extra });
  assert.equal(buildGoalFeedback(run({}), goal, [], now).headline, "Rustige loop te snel");
  assert.equal(buildGoalFeedback(run({ movingTimeS: 2880 }), goal, [], now).headline, "Rustig gelopen, zoals bedoeld");
  const race = buildGoalFeedback(run({ kindOverride: "race", distanceM: 21100, movingTimeS: 6900 }), goal, [], now);
  assert.equal(race.tone, "warning");
  assert.match(race.headline, /Nog 14 s\/km/);
  assert.equal(buildGoalFeedback(run({ startDate: new Date("2026-01-01T10:00:00Z") }), goal, [], now), null);
});

test("a fast session that stayed well under target pace gets one repetition less", () => {
  const goal = { distanceM: 21097, raceDate: "2027-01-24", targetPaceSecPerKm: 313, targetTimeS: 6600, name: null };
  const lap = (distance, moving_time) => ({ distance, moving_time });
  const slow = { ...randomRun(1), kindOverride: "interval", startDate: new Date("2026-12-20T10:00:00Z"), distanceM: 9000, movingTimeS: 3200, raw: { laps: [lap(2000, 900), lap(800, 265), lap(300, 180), lap(800, 265), lap(300, 180), lap(800, 265), lap(300, 180), lap(800, 265), lap(1500, 680)] } };
  const context = { recoveryScore: 80, loadChangePct: 0, generalAdvice: { label: "x", detail: "x", coach: "x" } };
  const runs = [slow, ...[3, 9, 16].map((back, index) => ({ ...randomRun(index + 2), kindOverride: "long", startDate: new Date(now.getTime() - back * 86_400_000), distanceM: 17000, movingTimeS: 6000, raw: {} }))];
  const details = buildGoalPlan(goal, runs, context, now).weeks.flatMap((week) => week.days).map((day) => day.detail).join(" ");
  assert.match(details, /Eén herhaling minder/);
});

test("every planned run carries the exact Apple Watch input, with the same numbers as the text", () => {
  const goal = { distanceM: 21097, raceDate: "2027-01-24", targetPaceSecPerKm: 313, targetTimeS: 6600, name: null };
  const context = { recoveryScore: 80, loadChangePct: 0, generalAdvice: { label: "x", detail: "x", coach: "x" } };
  const runs = [3, 9, 16].map((back, index) => ({ ...randomRun(index + 1), name: "Duurloop", kindOverride: "long", startDate: new Date(now.getTime() - back * 86_400_000), distanceM: 18000, movingTimeS: 6300, raw: {} }));
  const plan = buildGoalPlan(goal, runs, context, now);
  const days = [...plan.weeks.flatMap((week) => week.days), plan.raceDay];
  for (const day of days) assert.equal(Boolean(day.watch), day.tone !== "rest", `${day.date} ${day.title}`);
  const interval = days.find((day) => day.title === "Intervaltraining (snelheid)").watch;
  assert.deepEqual(interval.blocks[1], { repeat: 6, steps: [{ part: "Inspanning", goal: "Afstand 1,00 km", alert: "Tempo, bereik 4:50–5:00 /km" }, { part: "Herstel", goal: "Tijd 2:00", alert: "Geen" }] });
  assert.deepEqual(interval.blocks.map((block) => block.steps[0].part), ["Warming-up", "Inspanning", "Cooling-down"]);
  assert.deepEqual(plan.raceDay.watch.blocks.map((block) => block.steps[0].goal), ["Afstand 5,00 km", "Afstand 12,00 km", "Afstand 4,10 km"]);
});
