import assert from "node:assert/strict";
import test from "node:test";
import { buildTargetProfile, clockText, judgeTargetTime, reachableGain } from "../src/lib/goal-time.ts";
import { parseGoalInput, raceTimeS, timeFromParts } from "../src/lib/goal-plan.ts";

const now = new Date("2026-12-24T12:00:00Z");
const run = (daysAgo, distanceM, movingTimeS, raw = {}) => ({ id: daysAgo, name: "Run", startDate: new Date(now.getTime() - daysAgo * 86_400_000), distanceM, movingTimeS, paceMinPerKm: movingTimeS / 60 / (distanceM / 1000), avgHr: null, maxHr: null, elevationM: null, cadenceSpm: null, sufferScore: null, workoutType: null, kindOverride: null, raw });

test("no prediction below three recent runs", () => {
  const profile = buildTargetProfile([run(3, 10000, 3300), run(10, 8000, 2700)], 10000, now);
  assert.equal(profile.predictedS, null);
  assert.equal(judgeTargetTime(profile, 3200, 8).level, "onbekend");
  assert.equal(profile.best.timeS, 3300);
});

test("prediction uses the strongest recent performance, including best efforts, and adds a margin without long runs", () => {
  const runs = [run(3, 10000, 3300), run(10, 8000, 2800, { best_efforts: [{ name: "5K", elapsed_time: 1500 }] }), run(20, 18000, 6600)];
  const tenK = buildTargetProfile(runs, 10000, now);
  assert.equal(tenK.predictedS, Math.round(1500 * 2 ** 1.06));
  assert.equal(tenK.basis.distanceM, 5000);
  assert.equal(tenK.enduranceShort, false);
  const half = buildTargetProfile(runs.slice(0, 2).concat(run(30, 9000, 3100)), 21097, now);
  assert.ok(half.enduranceShort);
  assert.equal(half.predictedS, Math.round(1500 * (21097 / 5000) ** 1.06 * 1.03));
});

test("judgment depends on the gap and the weeks left", () => {
  const profile = { distanceM: 21097, predictedS: 7200, basis: null, best: null, longestKm: 18, enduranceShort: false, samples: 5 };
  assert.equal(judgeTargetTime(profile, 7800, 10).level, "ruim");
  assert.equal(judgeTargetTime(profile, 7200, 10).level, "haalbaar");
  assert.equal(judgeTargetTime(profile, 6950, 12).level, "ambitieus");
  const sharp = judgeTargetTime(profile, 6950, 2);
  assert.equal(sharp.level, "te-scherp");
  assert.ok(sharp.suggestedS > 7100 && sharp.suggestedS <= 7200);
  assert.equal(reachableGain(100), 0.06);
  assert.equal(clockText(6900), "1:55:00");
  assert.equal(clockText(1500), "25:00");
});

test("the typed total time is stored exactly", () => {
  assert.equal(timeFromParts("1", "52", "45"), 6765);
  assert.equal(timeFromParts("", "65", ""), 3900);
  assert.equal(timeFromParts("1", "75", ""), null);
  assert.equal(timeFromParts("", "10", "75"), null);
  const { goal } = parseGoalInput("21097", "2027-03-07", 6765, "2026-12-24");
  assert.equal(raceTimeS(goal), 6765);
  assert.equal(goal.targetPaceSecPerKm, 321);
  assert.ok(parseGoalInput("21097", "2027-03-07", 0, "2026-12-24").error);
  assert.equal(raceTimeS({ distanceM: 10000, targetPaceSecPerKm: 330 }), 3300);
});
