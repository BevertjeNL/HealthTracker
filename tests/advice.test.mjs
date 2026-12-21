import assert from "node:assert/strict";
import test from "node:test";
import { buildRecoveryAdvice, buildRunAdvice, buildWeightAdvice } from "../src/lib/advice.ts";

const trend = (key, current, baseline, deltaPct, severity, direction) => ({ key, label: key, unit: "", current, currentAgeDays: 0, baseline, deltaPct, samples: 10, baselineSd: 3, zScore: 0, severity, recentDays: 7, baselineDays: 28, recentCount: 7, baselineCount: 20, direction, series: [] });
const balance = (ratio, tone = "good") => ({ acute: 100, chronic: 100, ratio, tone, label: "In balans", detail: "" });
const ok = { level: "ok", title: "", detail: "", signals: [] };
const response = { buckets: [], enough: false, summary: "", recoveryDays: null };
const base = { trends: { hrvMs: trend("hrvMs", 60, 62, -3, "normal", "flat"), restingHeartRate: trend("restingHeartRate", 50, 50, 0, "normal", "flat") }, balance: balance(1), alert: ok, response, healthAgeDays: 0, daysSinceLastRun: 1 };

test("recovery without HRV and resting HR gives no judgement", () => {
  const card = buildRecoveryAdvice({ ...base, trends: { hrvMs: trend("hrvMs", null, null, null, null, "unknown"), restingHeartRate: trend("restingHeartRate", null, null, null, null, "unknown") } });
  assert.equal(card.tone, "neutral");
  assert.match(card.verdict, /Nog geen herstelbeeld/);
});

test("recovery is good inside own swing and critical on a stop alert", () => {
  assert.equal(buildRecoveryAdvice(base).tone, "good");
  const stop = buildRecoveryAdvice({ ...base, alert: { ...ok, level: "stop" } });
  assert.equal(stop.tone, "critical");
  assert.match(stop.tips[0], /intensiteit/);
  assert.ok(stop.tips.length <= 3);
});

test("recovery warns on a high load ratio and notes stale data", () => {
  const card = buildRecoveryAdvice({ ...base, balance: balance(1.6, "critical"), healthAgeDays: 5 });
  assert.equal(card.tone, "warning");
  assert.ok(card.analysis.some((line) => line.includes("5 dagen oud")));
});

const weights = (start, values) => values.map((value, index) => ({ date: new Date(Date.parse(`${start}T12:00:00Z`) + index * 86_400_000 * 3).toISOString().slice(0, 10), value }));

test("weight advice needs enough measurements before it names a trend", () => {
  assert.equal(buildWeightAdvice({ points: [], today: "2026-10-18", weeklyKm: null, recoveryWarning: false }).verdict, "Nog geen gewicht");
  const few = buildWeightAdvice({ points: [{ date: "2026-10-17", value: 80 }], today: "2026-10-18", weeklyKm: 20, recoveryWarning: false });
  assert.equal(few.verdict, "Nog geen trend");
});

test("weight advice reads a steady fall and flags a fast one with high mileage", () => {
  const slow = weights("2026-07-01", Array.from({ length: 36 }, (_, i) => 82 - i * 0.05));
  const card = buildWeightAdvice({ points: slow, today: slow.at(-1).date, weeklyKm: 30, recoveryWarning: false });
  assert.equal(card.tone, "good");
  const fast = weights("2026-07-01", Array.from({ length: 36 }, (_, i) => 90 - i * 0.4));
  const quick = buildWeightAdvice({ points: fast, today: fast.at(-1).date, weeklyKm: 40, recoveryWarning: true });
  assert.equal(quick.tone, "warning");
  assert.match(quick.tips[0], /koolhydraten/);
});

const load = (day, kind, km = 8, minutes = 48) => ({ id: 1, day, name: "x", kind, km, minutes, avgHr: 140, paceMinPerKm: 6, load: 50, loadBasis: "hartslag", efficiency: 1, watts: null });
const week = (weekStart, km, runs) => ({ weekStart, km, runs, load: 0, hrv: null, rhr: null, longestKm: 0 });
const unknown = { tone: "unknown", label: "", detail: "" };

test("run advice refuses to judge fewer than three runs", () => {
  const card = buildRunAdvice({ loads: [load("2026-10-10", "easy")], weeks: [], fitness: unknown, today: "2026-10-18" });
  assert.equal(card.tone, "neutral");
});

test("run advice flags too much hard running and fast volume growth", () => {
  const loads = ["2026-10-02", "2026-10-05", "2026-10-09", "2026-10-12", "2026-10-16"].map((day, i) => load(day, i % 2 ? "interval" : "easy"));
  const weeks = [week("a", 10, 2), week("b", 10, 2), week("c", 10, 2), week("d", 10, 2), week("e", 20, 3), week("f", 20, 3), week("g", 20, 3), week("h", 20, 3)];
  const card = buildRunAdvice({ loads, weeks, fitness: unknown, today: "2026-10-18" });
  assert.equal(card.tone, "warning");
  assert.ok(card.tips.length <= 3 && card.tips.length >= 1);
  assert.ok(card.analysis.some((line) => line.includes("100% meer")));
});

test("run advice suggests a tempo run after four easy weeks", () => {
  const loads = Array.from({ length: 9 }, (_, i) => load(`2026-10-${String(1 + i * 2).padStart(2, "0")}`, "easy"));
  const weeks = Array.from({ length: 8 }, (_, i) => week(String(i), 20, 2));
  const card = buildRunAdvice({ loads, weeks, fitness: { tone: "good", label: "Je wordt zuiniger", detail: "x" }, today: "2026-10-18" });
  assert.ok(card.tips.some((tip) => tip.includes("tempo of interval")));
});
