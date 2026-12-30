import assert from "node:assert/strict";
import test from "node:test";
import { buildRunVerdicts } from "../src/lib/run-verdicts.ts";
import { buildKmBars, targetLinePct } from "../src/lib/run-visual.ts";

const goal = { distanceM: 21097, raceDate: "2027-01-24", targetPaceSecPerKm: 313, targetTimeS: 6600, name: "Zoetermeer" };
const base = { kind: "long", distanceM: 24200, movingTimeS: 8330, hr: 159, maxHr: 185, load: 377, recentLoads: [120, 150, 180], units: [], pacing: { splitDiffSec: 14 }, half: { timeS: 7094, method: "splits", note: "" }, goal };
const status = (result, key) => result.items.find((item) => item.key === key).status;

test("every figure of a long run gets a colour and at most two recommendations", () => {
  const result = buildRunVerdicts(base);
  assert.equal(status(result, "tempo"), "good");
  assert.equal(status(result, "halve"), "good");
  assert.equal(status(result, "hartslag"), "warn");
  assert.equal(status(result, "verdeling"), "bad");
  assert.equal(status(result, "afstand"), "good");
  assert.equal(status(result, "belasting"), "bad");
  assert.equal(result.status, "bad");
  assert.equal(result.advice.length, 2);
  assert.match(result.target, /Zoetermeer · doel 1:50:00 \(5:13\/km\)/);
});

test("a race is measured against the target pace and time", () => {
  const result = buildRunVerdicts({ ...base, kind: "race", distanceM: 21100, movingTimeS: 6540, half: { timeS: 6539, method: "splits", note: "" } });
  assert.equal(status(result, "tempo"), "good");
  assert.equal(status(result, "halve"), "good");
});

test("without a goal or enough data nothing is invented", () => {
  const result = buildRunVerdicts({ ...base, goal: null, hr: null, load: null, pacing: null, half: null });
  assert.equal(result, null);
});

test("the target-pace line fits on the same scale as the bars", () => {
  const unit = (index, timeS) => ({ index, label: String(index), distanceM: 1000, timeS, partial: false, hr: null });
  const units = [unit(1, 340), unit(2, 345), unit(3, 350)];
  const pct = targetLinePct(units, 313);
  assert.ok(pct > 90 && pct <= 100);
  assert.ok(buildKmBars(units, 313).every((bar) => bar.heightPct < pct));
});
