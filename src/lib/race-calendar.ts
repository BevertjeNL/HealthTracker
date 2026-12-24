import type { PlanDay, SavedRace } from "./goal-plan.ts";

// Pure maandkalender voor de wedstrijdpagina: geplande sessies, gelopen runs en wedstrijden per dag.
// Alles werkt op kalenderdagen (yyyy-MM-dd, Europe/Amsterdam); weken beginnen op maandag.

export type CalendarEntry =
  | { kind: "plan"; tone: PlanDay["tone"]; title: string; detail: string }
  | { kind: "done"; id: number; title: string; km: number }
  | { kind: "race"; id: number; title: string; name: string | null; distanceM: number; targetPaceSecPerKm: number; targetTimeS: number | null };

export type CalendarDay = { date: string; day: number; inMonth: boolean; isToday: boolean; isPast: boolean; entries: CalendarEntry[] };
export type CalendarWeek = { days: CalendarDay[]; km: number; runs: number };
export type CalendarMonth = { month: string; label: string; prev: string; next: string; isCurrent: boolean; weeks: CalendarWeek[]; runs: number; km: number };
export type CalendarRun = { id: number; day: string; name: string; km: number };

const DAY_MS = 86_400_000;
const dayMs = (date: string) => new Date(`${date}T12:00:00Z`).getTime();
const addDays = (date: string, days: number) => new Date(dayMs(date) + days * DAY_MS).toISOString().slice(0, 10);
/** 0 = maandag … 6 = zondag */
const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;

export function isMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0, 4)) >= 2000 && Number(value.slice(0, 4)) <= 2100;
}
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(dayMs(value)) && new Date(dayMs(value)).toISOString().slice(0, 10) === value;
export function shiftMonth(month: string, delta: number) {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function buildCalendarMonth(month: string, today: string, input: { planDays: PlanDay[]; races: (Pick<SavedRace, "id" | "raceDate" | "distanceM" | "targetPaceSecPerKm"> & { name?: string | null; targetTimeS?: number | null })[]; runs: CalendarRun[] }): CalendarMonth {
  const first = `${month}-01`;
  const gridStart = addDays(first, -weekday(first));
  const lastOfMonth = addDays(shiftMonthStart(month), -1);
  const gridEnd = addDays(lastOfMonth, 6 - weekday(lastOfMonth));
  const plan = new Map(input.planDays.map((day) => [day.date, day]));
  const races = new Map(input.races.map((race) => [race.raceDate, race]));
  const runsByDay = new Map<string, CalendarRun[]>();
  for (const run of input.runs) runsByDay.set(run.day, [...(runsByDay.get(run.day) ?? []), run]);

  const weeks: CalendarWeek[] = [];
  let totalKm = 0;
  let totalRuns = 0;
  for (let start = gridStart; start <= gridEnd; start = addDays(start, 7)) {
    const days: CalendarDay[] = [];
    let weekKm = 0;
    let weekRuns = 0;
    for (let offset = 0; offset < 7; offset++) {
      const date = addDays(start, offset);
      const entries: CalendarEntry[] = [];
      const done = runsByDay.get(date) ?? [];
      for (const run of done) entries.push({ kind: "done", id: run.id, title: run.name || "Run", km: run.km });
      const race = races.get(date);
      if (race) entries.push({ kind: "race", id: race.id, title: race.name || (race.distanceM === 21097 ? "Halve marathon" : `${race.distanceM / 1000} km`), name: race.name ?? null, distanceM: race.distanceM, targetPaceSecPerKm: race.targetPaceSecPerKm, targetTimeS: race.targetTimeS ?? null });
      const planned = plan.get(date);
      // Een geplande sessie telt alleen als hij nog komt of als er die dag niets is gelopen; de wedstrijd staat al als eigen vermelding.
      if (planned && planned.tone !== "rest" && planned.tone !== "race" && (date >= today || done.length === 0)) entries.push({ kind: "plan", tone: planned.tone, title: planned.title, detail: planned.detail });
      const inMonth = date.slice(0, 7) === month;
      if (inMonth) { weekKm += done.reduce((sum, run) => sum + run.km, 0); weekRuns += done.length; }
      days.push({ date, day: Number(date.slice(8, 10)), inMonth, isToday: date === today, isPast: date < today, entries });
    }
    weeks.push({ days, km: Math.round(weekKm * 10) / 10, runs: weekRuns });
    totalKm += weekKm;
    totalRuns += weekRuns;
  }
  const label = new Intl.DateTimeFormat("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T12:00:00Z`));
  return { month, label, prev: shiftMonth(month, -1), next: shiftMonth(month, 1), isCurrent: today.slice(0, 7) === month, weeks, runs: totalRuns, km: Math.round(totalKm * 10) / 10 };
}

function shiftMonthStart(month: string) { return `${shiftMonth(month, 1)}-01`; }

const amsterdamDay = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
export function toCalendarRuns(runs: { id: number; name: string | null; startDate: Date; distanceM: number | null }[]): CalendarRun[] {
  return runs.map((run) => ({ id: run.id, day: amsterdamDay(run.startDate), name: run.name ?? "", km: Math.round(((run.distanceM ?? 0) / 1000) * 10) / 10 }));
}
/** De maandag-tot-zondagweek waarin `today` valt, uit het maandraster. */
export function currentWeek(month: CalendarMonth, today: string): CalendarWeek | null {
  return month.weeks.find((week) => week.days.some((day) => day.date === today)) ?? null;
}
