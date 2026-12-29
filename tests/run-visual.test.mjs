import assert from "node:assert/strict";
import test from "node:test";
import { buildHrZones, buildKmBars, buildRunBadges } from "../src/lib/run-visual.ts";

const unit = (index, timeS, extra = {}) => ({ index, label: String(index), distanceM: 1000, timeS, hr: 140, elevM: 0, gapSpeed: null, cadenceSpm: null, watts: null, partial: false, ...extra });

test("bars are colored against the average and faster means taller", () => {
  const bars = buildKmBars([unit(1, 330), unit(2, 300), unit(3, 270)]);
  assert.deepEqual(bars.map((bar) => bar.tone), ["slow", "steady", "fast"]);
  assert.ok(bars[2].heightPct > bars[1].heightPct && bars[1].heightPct > bars[0].heightPct);
  assert.equal(bars[2].heightPct, 100);
});

test("a flat run stays flat and too few full kilometers give no bars", () => {
  const flat = buildKmBars([unit(1, 300), unit(2, 302), unit(3, 304)]);
  assert.ok(flat[0].heightPct - flat[2].heightPct < 10);
  assert.deepEqual(buildKmBars([unit(1, 300), unit(2, 300)]), []);
});

test("heart rate zones use time per share of max heart rate", () => {
  const zones = buildHrZones([unit(1, 300, { hr: 120 }), unit(2, 300, { hr: 150 }), unit(3, 600, { hr: 185 })], 200);
  assert.deepEqual(zones.map((zone) => [zone.zone, zone.pct]), [[2, 25], [3, 25], [5, 50]]);
  assert.deepEqual(buildHrZones([unit(1, 300), unit(2, 300), unit(3, 300)], null), []);
});

test("badges only compare with earlier runs and need at least three of them", () => {
  const run = (id, distanceM, day) => ({ id, distanceM, startDate: new Date(Date.UTC(2026, 0, day)) });
  const current = run(4, 22_000, 10);
  const earlier = [run(1, 5000, 1), run(2, 8000, 2), run(3, 10000, 3)];
  const texts = buildRunBadges(current, [...earlier, current, run(5, 30_000, 20)], []).map((badge) => badge.text);
  assert.ok(texts.includes("Je langste run tot dan toe"));
  assert.ok(texts.some((text) => text.startsWith("Halve marathon gehaald")));
  assert.equal(buildRunBadges(current, earlier.slice(0, 2), []).some((badge) => badge.icon === "🏆"), false);
});
