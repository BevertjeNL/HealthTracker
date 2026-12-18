import test from "node:test";
import assert from "node:assert/strict";
import { assessIntervalSession, detectTimedIntervals } from "../src/lib/interval-session.ts";
import { classifyRun, kindSource, runIntent } from "../src/lib/run-analysis.ts";
import { buildRunLesson } from "../src/lib/run-lesson.ts";

// Synthetic watch workout: lap = [seconds, pace s/km, avg hr]
const lap = ([timeS, paceSec, hr]) => ({ moving_time: timeS, distance: (timeS / paceSec) * 1000, average_heartrate: hr, max_heartrate: hr + 6 });
const workout = ({ reps = 10, work = 45, rest = 60, fastPace = () => 230, recPace = 360, warm = 600, cool = 300, hrOf = (i) => 160 + i } = {}) => {
  const laps = [[warm, 370, 130]];
  for (let i = 0; i < reps; i++) { laps.push([work, fastPace(i), hrOf(i)], [rest, recPace, 140 + i / 2]); }
  laps.push([cool, 380, 125]);
  return { laps: laps.map(lap) };
};

test("short time-based reps are recognised from the laps, with warm-up and cool-down", () => {
  const session = detectTimedIntervals(workout());
  assert.equal(session.reps.length, 10);
  assert.equal(session.recoveries.length, 9);
  assert.equal(session.warmupS, 600);
  assert.equal(session.cooldownS, 300 + 60);
  assert.equal(Math.round(session.workMedianS), 45);
  assert.equal(Math.round(session.fastPaceSec), 230);
  assert.equal(session.confidence, "hoog");
});

test("kilometre auto-laps, an easy run and irregular laps are not an interval session", () => {
  const autoLaps = { laps: Array.from({ length: 10 }, (_, i) => lap([i % 2 ? 300 : 240, i % 2 ? 300 : 240, 150])).map((l) => ({ ...l, distance: 1000 })) };
  assert.equal(detectTimedIntervals(autoLaps), null);
  assert.equal(detectTimedIntervals({ laps: Array.from({ length: 8 }, () => lap([300, 330, 140])) }), null);
  assert.equal(detectTimedIntervals({ laps: [[300, 330], [20, 240], [200, 330], [150, 240], [40, 330], [600, 240], [60, 330]].map((l) => lap([...l, 150])) }), null);
  assert.equal(detectTimedIntervals({}), null);
  assert.equal(detectTimedIntervals(workout({ reps: 2 })), null);
});

test("an unlabelled watch workout is classified and judged as an interval, a label or choice still wins", () => {
  const raw = workout();
  assert.equal(classifyRun({ name: "Ochtendrun", workoutType: null, distanceM: 6000, raw }), "interval");
  assert.equal(kindSource({ name: "Ochtendrun", workoutType: null, raw }), "rondes");
  assert.equal(runIntent({ name: "Ochtendrun", workoutType: null, raw }), "structured");
  assert.equal(classifyRun({ name: "Ochtendrun", kindOverride: "easy", raw }), "easy");
  assert.equal(classifyRun({ name: "Wedstrijd 10 km", workoutType: 1, raw }), "race");
  assert.equal(classifyRun({ name: "Ochtendrun", workoutType: null, distanceM: 6000, raw: {} }), "easy");
});

test("fading reps get a lower start target and the same set-up next time", () => {
  const session = detectTimedIntervals(workout({ fastPace: (i) => 225 + i * 3 }));
  assert.ok(session.fadeSec >= 8);
  const result = assessIntervalSession(session, { weeksToRace: null });
  assert.equal(result.tone, "warning");
  assert.match(result.improve, /zakte/);
  assert.match(result.plan.setup, /Zelfde opzet: 10 × 45 s/);
  assert.match(result.meaning, /niet op het tempo of verval over de hele run/);
});

test("a hot first rep is called out, even reps add volume, and the long-term line follows the weeks to the half", () => {
  const hot = assessIntervalSession(detectTimedIntervals(workout({ fastPace: (i) => (i === 0 ? 215 : 232) })), { weeksToRace: null });
  assert.match(hot.improve, /eerste herhaling/);
  const even = assessIntervalSession(detectTimedIntervals(workout()), { weeksToRace: 20, thresholdPaceSec: 270 });
  assert.equal(even.tone, "good");
  assert.match(even.plan.setup, /^12 × 45 s/);
  assert.match(even.plan.longTerm, /drempeltraining.*4:30\/km/);
  assert.match(assessIntervalSession(detectTimedIntervals(workout()), { weeksToRace: 8 }).plan.longTerm, /Nog 8 weken/);
  assert.match(assessIntervalSession(detectTimedIntervals(workout()), { weeksToRace: 4 }).plan.longTerm, /halvemarathontempo/);
  assert.match(assessIntervalSession(detectTimedIntervals(workout()), { weeksToRace: 2 }).plan.longTerm, /Voeg niets nieuws toe/);
});

test("recovery that is too fast is flagged", () => {
  const result = assessIntervalSession(detectTimedIntervals(workout({ recPace: 270 })), { weeksToRace: null });
  assert.equal(result.tone, "warning");
  assert.match(result.improve, /joggen/);
});

test("the lesson for a recognised interval carries the plan; without laps the old lesson stays", () => {
  const assessment = assessIntervalSession(detectTimedIntervals(workout()), { weeksToRace: null });
  const lesson = buildRunLesson("interval", null, null, "Rust.", null, assessment);
  assert.equal(lesson.headline, "10 × 45 s snel, 60 s herstel");
  assert.ok(lesson.intervalPlan.longTerm.length > 20);
  assert.equal(buildRunLesson("interval", null, null, "Rust.").intervalPlan, undefined);
});
