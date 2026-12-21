import assert from "node:assert/strict";
import test from "node:test";
import { buildCalendarMonth, isDay, isMonth, shiftMonth } from "../src/lib/race-calendar.ts";

const empty = { planDays: [], races: [], runs: [] };

test("month grid starts on Monday, ends on Sunday and covers whole weeks", () => {
  const month = buildCalendarMonth("2026-10", "2026-10-18", empty);
  for (const week of month.weeks) assert.equal(week.days.length, 7);
  assert.equal(month.weeks[0].days[0].date, "2026-09-28");
  assert.equal(month.weeks.at(-1).days.at(-1).date, "2026-11-01");
  assert.equal(month.weeks.flatMap((w) => w.days).filter((d) => d.inMonth).length, 31);
  assert.equal(month.weeks.flatMap((w) => w.days).filter((d) => d.isToday).length, 1);
});

test("month navigation wraps over year boundaries and rejects bad input", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.ok(isMonth("2026-10"));
  assert.ok(!isMonth("2026-13"));
  assert.ok(!isMonth("garbage"));
  assert.ok(isDay("2026-02-28"));
  assert.ok(!isDay("2026-02-30"));
});

test("done runs, races and upcoming sessions land on the right days; rest days stay empty", () => {
  const month = buildCalendarMonth("2026-10", "2026-10-18", {
    planDays: [
      { date: "2026-10-20", title: "Rustige duurloop", detail: "", tone: "easy", status: "planned", actualKm: null },
      { date: "2026-10-21", title: "Rust", detail: "", tone: "rest", status: "planned", actualKm: null },
      { date: "2026-10-10", title: "Tempo", detail: "", tone: "quality", status: "run-recorded", actualKm: 8 },
    ],
    races: [{ id: 3, raceDate: "2026-10-25", distanceM: 21097, targetPaceSecPerKm: 320 }],
    runs: [{ id: 9, day: "2026-10-10", name: "Tempo", km: 8.2 }, { id: 10, day: "2026-10-12", name: "Duurloop", km: 6 }],
  });
  const days = new Map(month.weeks.flatMap((w) => w.days).map((d) => [d.date, d]));
  assert.equal(days.get("2026-10-20").entries[0].kind, "plan");
  assert.equal(days.get("2026-10-21").entries.length, 0);
  assert.equal(days.get("2026-10-25").entries[0].kind, "race");
  assert.deepEqual(days.get("2026-10-10").entries.map((e) => e.kind), ["done"]);
  assert.equal(month.runs, 2);
  assert.equal(month.km, 14.2);
});
