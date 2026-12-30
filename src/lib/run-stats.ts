// Pure statistics over the whole run history. Calendar days are Europe/Amsterdam; day arithmetic uses UTC day numbers.
export type StatRun = {
  startDate: Date;
  distanceM: number | null;
  movingTimeS: number | null;
  elevationGainM: number | null;
  avgPaceMinPerKm: number | null;
  avgHeartRate?: number | null;
  name?: string | null;
  id?: number;
  raw?: unknown;
};

const DAY = 86_400_000;
const MIN_SAMPLES = 3;
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" });
const hourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", hour: "2-digit", hourCycle: "h23" });

export const localDay = (date: Date) => dayFormat.format(date);
const localHour = (date: Date) => Number(hourFormat.format(date));
export const dayNumberOf = (year: number, month: number, day: number) => Math.round(Date.UTC(year, month - 1, day) / DAY);
export const dayNumber = (text: string) => { const [y, m, d] = text.split("-").map(Number); return dayNumberOf(y, m, d); };
export const dayText = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
// 1970-01-01 was a Thursday, so day number 0 has weekday index 3 (Monday = 0). Weeks start on Monday.
export const weekdayIndex = (n: number) => (((n + 3) % 7) + 7) % 7;
export const weekIndex = (n: number) => Math.floor((n + 3) / 7);

export const WEEKDAYS = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"] as const;
export const DAY_PARTS = [
  { label: "Ochtend", range: "05:00 tot 12:00" },
  { label: "Middag", range: "12:00 tot 18:00" },
  { label: "Avond", range: "18:00 tot 23:00" },
  { label: "Nacht", range: "23:00 tot 05:00" },
] as const;
export const LANDMARKS = [
  { name: "Brussel", km: 175 }, { name: "Parijs", km: 430 }, { name: "Berlijn", km: 580 }, { name: "Wenen", km: 940 },
  { name: "Rome", km: 1300 }, { name: "Madrid", km: 1480 }, { name: "Moskou", km: 2150 }, { name: "New York", km: 5850 },
  { name: "Kaapstad", km: 9650 }, { name: "Sydney", km: 16600 }, { name: "een rondje om de aarde", km: 40075 }, { name: "de maan", km: 384400 },
] as const;
const MONTH_SHORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

// Strava best efforts: fastest stretch of a given distance inside any run. Names as Strava sends them, compared case-insensitively.
export const PR_DISTANCES = [
  { name: "1k", label: "1 km", m: 1000 }, { name: "1 mile", label: "1 mijl", m: 1609.344 }, { name: "5k", label: "5 km", m: 5000 },
  { name: "10k", label: "10 km", m: 10000 }, { name: "15k", label: "15 km", m: 15000 }, { name: "10 mile", label: "10 mijl", m: 16093.44 },
  { name: "20k", label: "20 km", m: 20000 }, { name: "half-marathon", label: "Halve marathon", m: 21097.5 }, { name: "30k", label: "30 km", m: 30000 },
  { name: "marathon", label: "Marathon", m: 42195 },
] as const;

// Round finish times worth chasing, slowest first. The next milestone is the first one strictly faster than the current record.
const hm = (h: number, m = 0, sec = 0) => h * 3600 + m * 60 + sec;
export const MILESTONES: Record<string, number[]> = {
  "1k": [hm(0, 4, 30), hm(0, 4, 15), hm(0, 4), hm(0, 3, 45), hm(0, 3, 30), hm(0, 3, 15), hm(0, 3)],
  "1 mile": [hm(0, 8), hm(0, 7, 30), hm(0, 7), hm(0, 6, 30), hm(0, 6), hm(0, 5, 30), hm(0, 5)],
  "5k": [hm(0, 30), hm(0, 28), hm(0, 27), hm(0, 26), hm(0, 25), hm(0, 24), hm(0, 23), hm(0, 22), hm(0, 21), hm(0, 20)],
  "10k": [hm(1), hm(0, 58), hm(0, 55), hm(0, 52, 30), hm(0, 50), hm(0, 47, 30), hm(0, 45), hm(0, 42, 30), hm(0, 40)],
  "15k": [hm(1, 30), hm(1, 25), hm(1, 20), hm(1, 15), hm(1, 10), hm(1, 5), hm(1)],
  "10 mile": [hm(1, 45), hm(1, 40), hm(1, 35), hm(1, 30), hm(1, 25), hm(1, 20), hm(1, 15), hm(1, 10)],
  "20k": [hm(2), hm(1, 55), hm(1, 50), hm(1, 45), hm(1, 40), hm(1, 35), hm(1, 30), hm(1, 25), hm(1, 20)],
  "half-marathon": [hm(2, 15), hm(2, 10), hm(2, 5), hm(2), hm(1, 55), hm(1, 50), hm(1, 45), hm(1, 40), hm(1, 35), hm(1, 30), hm(1, 25), hm(1, 20), hm(1, 15)],
  "30k": [hm(3, 30), hm(3, 15), hm(3), hm(2, 45), hm(2, 30), hm(2, 15), hm(2)],
  "marathon": [hm(5), hm(4, 45), hm(4, 30), hm(4, 15), hm(4), hm(3, 45), hm(3, 30), hm(3, 15), hm(3)],
};

type Effort = { day: string; timeS: number; runName: string | null; runId: number | null };
const effortsOf = (raw: unknown): Map<string, number> => {
  const found = new Map<string, number>();
  const list = raw && typeof raw === "object" ? (raw as { best_efforts?: unknown }).best_efforts : null;
  if (!Array.isArray(list)) return found;
  for (const effort of list) {
    if (!effort || typeof effort !== "object") continue;
    const { name, elapsed_time: time } = effort as { name?: unknown; elapsed_time?: unknown };
    if (typeof name !== "string" || typeof time !== "number" || !Number.isFinite(time) || time <= 0) continue;
    const key = name.trim().toLowerCase();
    if (!found.has(key) || time < found.get(key)!) found.set(key, time);
  }
  return found;
};

// Personal records per distance with how the record developed. A distance needs at least one effort; the development chart needs 3.
export function buildPersonalRecords(runs: StatRun[], now = new Date()) {
  const sorted = runs.filter((run) => run.startDate.getTime() <= now.getTime()).sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  const perRun = sorted.map((run) => ({ day: localDay(run.startDate), name: run.name ?? null, id: run.id ?? null, efforts: effortsOf(run.raw) }));
  const result = [];
  for (const distance of PR_DISTANCES) {
    const efforts: Effort[] = perRun.flatMap((run) => (run.efforts.has(distance.name) ? [{ day: run.day, timeS: run.efforts.get(distance.name)!, runName: run.name, runId: run.id }] : []));
    if (!efforts.length) continue;
    const progression: Effort[] = [];
    for (const effort of efforts) if (!progression.length || effort.timeS < progression[progression.length - 1].timeS) progression.push(effort);
    const best = progression[progression.length - 1];
    const before = progression.length > 1 ? progression[progression.length - 2] : null;
    const byYear = new Map<number, Effort>();
    const countByYear = new Map<number, number>();
    for (const effort of efforts) {
      const year = Number(effort.day.slice(0, 4));
      countByYear.set(year, (countByYear.get(year) ?? 0) + 1);
      if (!byYear.has(year) || effort.timeS < byYear.get(year)!.timeS) byYear.set(year, effort);
    }
    const pace = (timeS: number) => timeS / 60 / (distance.m / 1000);
    const next = (MILESTONES[distance.name] ?? []).find((timeS) => timeS < best.timeS) ?? null;
    const first = efforts[0];
    const target = next === null ? null : { timeS: next, gapS: best.timeS - next, pace: pace(next), paceGapS: (pace(best.timeS) - pace(next)) * 60 };
    // Progress since the first attempt only means something with a real history (3+ attempts).
    const sinceFirst = efforts.length >= MIN_SAMPLES && first.timeS > best.timeS ? { fromS: first.timeS, fromDay: first.day, gainS: first.timeS - best.timeS, pct: Math.round((1 - best.timeS / first.timeS) * 100) } : null;
    result.push({
      name: distance.name, label: distance.label, distanceM: distance.m, count: efforts.length,
      best: { ...best, pace: pace(best.timeS) },
      improvementS: before ? before.timeS - best.timeS : null, previousBestDay: before?.day ?? null,
      progression: progression.map((effort) => ({ ...effort, pace: pace(effort.timeS) })),
      efforts, chart: efforts.length >= MIN_SAMPLES, target, sinceFirst,
      years: [...byYear.entries()].sort((a, b) => a[0] - b[0]).map(([year, effort]) => ({ year, timeS: effort.timeS, pace: pace(effort.timeS), day: effort.day, count: countByYear.get(year) ?? 0 })),
    });
  }
  return result;
}
export type PersonalRecord = ReturnType<typeof buildPersonalRecords>[number];

type Item = { day: string; dn: number; km: number; timeS: number; elev: number; pace: number | null; hr: number | null; hour: number; name: string | null };
type Window = { km: number; runs: number; days: number };

const windowOf = (items: Item[], from: number, to: number): Window => {
  const picked = items.filter((item) => item.dn >= from && item.dn <= to);
  return { km: picked.reduce((sum, item) => sum + item.km, 0), runs: picked.length, days: new Set(picked.map((item) => item.dn)).size };
};

function compare(label: string, detail: string, current: Window, previous: Window) {
  // A percentage is only shown when the earlier period holds enough runs to be a fair baseline.
  const deltaPct = previous.runs >= MIN_SAMPLES && previous.km > 0 ? Math.round((current.km / previous.km - 1) * 100) : null;
  return { label, detail, current, previous, deltaPct };
}

function slope(values: number[]) {
  const n = values.length;
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((y, x) => { num += (x - meanX) * (y - meanY); den += (x - meanX) ** 2; });
  return den ? num / den : 0;
}

function longestStreak(sorted: number[]) {
  let best = { length: 0, from: 0, to: 0 };
  let start = 0;
  for (let i = 1; i <= sorted.length; i++) {
    if (i === sorted.length || sorted[i] !== sorted[i - 1] + 1) {
      const length = i - start;
      if (length > best.length) best = { length, from: sorted[start], to: sorted[i - 1] };
      start = i;
    }
  }
  return best;
}

// A streak is still alive when the last unit (day or week) is the current one or the one before it.
function currentStreak(sorted: number[], now: number) {
  const last = sorted.at(-1);
  if (last === undefined || last < now - 1) return 0;
  let length = 1;
  for (let i = sorted.length - 2; i >= 0 && sorted[i] === sorted[i + 1] - 1; i--) length++;
  return length;
}

const heatLevel = (km: number) => (km <= 0 ? 0 : km < 5 ? 1 : km < 10 ? 2 : km < 15 ? 3 : 4);

function groupMax(items: Item[], keyOf: (item: Item) => string | number) {
  const totals = new Map<string | number, number>();
  for (const item of items) totals.set(keyOf(item), (totals.get(keyOf(item)) ?? 0) + item.km);
  let best: { key: string | number; km: number } | null = null;
  for (const [key, km] of totals) if (!best || km > best.km) best = { key, km };
  return best;
}

// Rough, openly approximate equivalents: about 70 kcal per km and 165 steps per minute.
const KCAL_PER_KM = 70;
const STEPS_PER_MIN = 165;

function funFacts(items: Item[], totalKm: number, totalTimeS: number, totalElev: number) {
  const kcal = totalKm * KCAL_PER_KM;
  const hours = items.map((item) => item.hour);
  return {
    marathons: totalKm / 42.195, everests: totalElev / 8849, daysOnTheMove: totalTimeS / 86_400, earthPct: (totalKm / 40075) * 100,
    bananas: kcal / 105, stroopwafels: kcal / 140, steps: (totalTimeS / 60) * STEPS_PER_MIN, songs: totalTimeS / 210,
    heartbeats: items.reduce((sum, item) => sum + (item.hr ?? 0) * (item.timeS / 60), 0),
    trackLaps: totalKm / 0.4, afsluitdijk: totalKm / 32, domtoren: totalElev / 112,
    slothDays: totalKm / 0.25 / 24, boltHours: totalKm / 37.58,
    earliestHour: Math.min(...hours), latestHour: Math.max(...hours),
  };
}

/** One calendar year (Amsterdam) for the wrap-up: its runs and the moment to look back from. */
export function yearSlice(runs: StatRun[], year: number, now = new Date()) {
  const own = runs.filter((run) => localDay(run.startDate).startsWith(`${year}-`));
  const current = Number(localDay(now).slice(0, 4)) === year;
  return { runs: own, now: current ? now : new Date(`${year}-12-31T22:00:00Z`), current };
}

export function buildRunStats(runs: StatRun[], now = new Date()) {
  const items: Item[] = runs
    .filter((run) => (run.distanceM ?? 0) > 0 && run.startDate.getTime() <= now.getTime())
    .map((run) => {
      const day = localDay(run.startDate);
      return { day, dn: dayNumber(day), km: (run.distanceM ?? 0) / 1000, timeS: run.movingTimeS ?? 0, elev: run.elevationGainM ?? 0, pace: run.avgPaceMinPerKm ?? null, hr: run.avgHeartRate ?? null, hour: localHour(run.startDate), name: run.name ?? null };
    })
    .sort((a, b) => a.dn - b.dn);
  if (!items.length) return null;

  const todayText = localDay(now);
  const today = dayNumber(todayText);
  const [ty, tm, td] = todayText.split("-").map(Number);
  const sumKm = (list: Item[]) => list.reduce((sum, item) => sum + item.km, 0);
  const totalKm = sumKm(items);
  const totalTimeS = items.reduce((sum, item) => sum + item.timeS, 0);
  const totalElev = items.reduce((sum, item) => sum + item.elev, 0);
  const runDays = [...new Set(items.map((item) => item.dn))];
  const firstDn = items[0].dn;
  const lastDn = items[items.length - 1].dn;

  // Years and months
  const firstYear = Number(items[0].day.slice(0, 4));
  const years = [] as { year: number; km: number; ytdKm: number; runs: number; runDays: number; timeS: number; elev: number; avgPace: number | null; longestKm: number; avgKmPerRun: number; avgKmPerWeek: number; months: number[] }[];
  for (let year = firstYear; year <= ty; year++) {
    const list = items.filter((item) => item.day.startsWith(`${year}-`));
    // Years without a single run (no Strava data, e.g. 2021 to 2023) stay out of the overviews; the current year always shows.
    if (!list.length && year !== ty) continue;
    const km = sumKm(list);
    const timeS = list.reduce((sum, item) => sum + item.timeS, 0);
    const cut = dayNumberOf(year, tm, Math.min(td, daysInMonth(year, tm)));
    const from = Math.max(dayNumberOf(year, 1, 1), firstDn);
    const to = Math.min(dayNumberOf(year, 12, 31), today);
    const months = Array.from({ length: 12 }, (_, m) => sumKm(list.filter((item) => Number(item.day.slice(5, 7)) === m + 1)));
    years.push({
      year, km, runs: list.length, runDays: new Set(list.map((item) => item.dn)).size, timeS, elev: list.reduce((sum, item) => sum + item.elev, 0),
      ytdKm: sumKm(list.filter((item) => item.dn <= cut)),
      avgPace: km > 0 && timeS > 0 ? timeS / 60 / km : null,
      longestKm: list.reduce((max, item) => Math.max(max, item.km), 0),
      avgKmPerRun: list.length ? km / list.length : 0,
      avgKmPerWeek: to >= from ? km / ((to - from + 1) / 7) : 0,
      months,
    });
  }

  // Comparisons with earlier periods
  const monthStart = dayNumberOf(ty, tm, 1);
  const prevMonthY = tm === 1 ? ty - 1 : ty;
  const prevMonthM = tm === 1 ? 12 : tm - 1;
  const prevMonthStart = dayNumberOf(prevMonthY, prevMonthM, 1);
  const prevMonthCut = dayNumberOf(prevMonthY, prevMonthM, Math.min(td, daysInMonth(prevMonthY, prevMonthM)));
  const lastYearMonthStart = dayNumberOf(ty - 1, tm, 1);
  const lastYearCut = dayNumberOf(ty - 1, tm, Math.min(td, daysInMonth(ty - 1, tm)));
  const dateLabel = `${td} ${MONTH_SHORT[tm - 1]}`;
  const comparisons = [
    compare("Deze maand", `1 t/m ${dateLabel}, tegenover dezelfde dagen vorige maand`, windowOf(items, monthStart, today), windowOf(items, prevMonthStart, prevMonthCut)),
    compare("Zelfde maand vorig jaar", `1 t/m ${dateLabel}, tegenover ${ty - 1}`, windowOf(items, monthStart, today), windowOf(items, lastYearMonthStart, lastYearCut)),
    compare("Laatste 28 dagen", "tegenover de 28 dagen daarvoor", windowOf(items, today - 27, today), windowOf(items, today - 55, today - 28)),
    compare("Dit jaar tot nu", `1 jan t/m ${dateLabel}, tegenover ${ty - 1}`, windowOf(items, dayNumberOf(ty, 1, 1), today), windowOf(items, dayNumberOf(ty - 1, 1, 1), lastYearCut)),
  ];

  // Weekly trend: rolling 7-day windows ending today
  const weeks = Array.from({ length: 26 }, (_, i) => {
    const end = today - (25 - i) * 7;
    return { end: dayText(end), ...windowOf(items, end - 6, end) };
  });
  const recentWeeks = weeks.slice(-12);
  const enough = recentWeeks.filter((week) => week.runs > 0).length >= MIN_SAMPLES;
  const meanKmPerWeek = recentWeeks.reduce((sum, week) => sum + week.km, 0) / recentWeeks.length;
  const slopeKmPerWeek = slope(recentWeeks.map((week) => week.km));
  const trendPct = meanKmPerWeek > 0 ? (slopeKmPerWeek * 11) / meanKmPerWeek : 0;
  const trend = { weeks, enough, slopeKmPerWeek, meanKmPerWeek, direction: !enough ? ("unknown" as const) : trendPct > 0.1 ? ("up" as const) : trendPct < -0.1 ? ("down" as const) : ("flat" as const) };

  // Run days
  const weekdayRuns = Array(7).fill(0) as number[];
  const weekdayKm = Array(7).fill(0) as number[];
  for (const item of items) { weekdayRuns[weekdayIndex(item.dn)]++; weekdayKm[weekdayIndex(item.dn)] += item.km; }
  const favoriteWeekday = items.length >= MIN_SAMPLES ? weekdayRuns.indexOf(Math.max(...weekdayRuns)) : null;
  const partOf = (hour: number) => (hour >= 5 && hour < 12 ? 0 : hour >= 12 && hour < 18 ? 1 : hour >= 18 && hour < 23 ? 2 : 3);
  const dayPartRuns = Array(4).fill(0) as number[];
  for (const item of items) dayPartRuns[partOf(item.hour)]++;
  const favoriteDayPart = items.length >= MIN_SAMPLES ? dayPartRuns.indexOf(Math.max(...dayPartRuns)) : null;
  const weekendShare = totalKm > 0 ? (weekdayKm[5] + weekdayKm[6]) / totalKm : 0;

  // Calendar heatmap: 53 weeks ending with the current week
  const byDayKm = new Map<number, number>();
  for (const item of items) byDayKm.set(item.dn, (byDayKm.get(item.dn) ?? 0) + item.km);
  const startWeek = weekIndex(today) - 52;
  const heatmap = Array.from({ length: 53 }, (_, col) => Array.from({ length: 7 }, (_, row) => {
    const dn = (startWeek + col) * 7 - 3 + row;
    const km = byDayKm.get(dn) ?? 0;
    return { day: dayText(dn), km, level: heatLevel(km), future: dn > today };
  }));
  const heatmapMonths = heatmap.map((column, i) => {
    const month = Number(column[0].day.slice(5, 7));
    const previous = i === 0 ? 0 : Number(heatmap[i - 1][0].day.slice(5, 7));
    return month !== previous ? MONTH_SHORT[month - 1] : null;
  });
  const heatmapDays = heatmap.flat().filter((cell) => !cell.future);

  // Streaks and breaks
  const weekIdxs = [...new Set(runDays.map(weekIndex))];
  let longestBreak = { days: 0, from: 0, to: 0 };
  for (let i = 1; i < runDays.length; i++) {
    const gap = runDays[i] - runDays[i - 1] - 1;
    // A gap that spans a whole calendar year without runs is missing data, not a break.
    if (Number(dayText(runDays[i]).slice(0, 4)) - Number(dayText(runDays[i - 1]).slice(0, 4)) >= 2) continue;
    if (gap > longestBreak.days) longestBreak = { days: gap, from: runDays[i - 1], to: runDays[i] };
  }
  const thisYear = years[years.length - 1];
  const daysThisYear = today - dayNumberOf(ty, 1, 1) + 1;

  // Records
  const record = (item: Item | null) => (item ? { day: item.day, name: item.name, km: item.km, timeS: item.timeS, elev: item.elev, pace: item.pace } : null);
  const longest = items.reduce((best, item) => (item.km > best.km ? item : best), items[0]);
  const longestTime = items.reduce((best, item) => (item.timeS > best.timeS ? item : best), items[0]);
  const climb = items.reduce((best, item) => (item.elev > best.elev ? item : best), items[0]);
  const bestDay = groupMax(items, (item) => item.dn);
  const bestWeek = groupMax(items, (item) => weekIndex(item.dn));
  const bestMonth = groupMax(items, (item) => item.day.slice(0, 7));

  // Distance mix
  const buckets = [
    { label: "Tot 5 km", min: 0, max: 5 }, { label: "5 tot 10 km", min: 5, max: 10 }, { label: "10 tot 15 km", min: 10, max: 15 },
    { label: "15 tot 21 km", min: 15, max: 21.0975 }, { label: "Halve marathon of meer", min: 21.0975, max: Infinity },
  ].map((bucket) => ({ label: bucket.label, runs: items.filter((item) => item.km >= bucket.min && item.km < bucket.max).length }));

  // Fun equivalents
  const reached = [...LANDMARKS].reverse().find((landmark) => landmark.km <= totalKm) ?? null;
  const next = LANDMARKS.find((landmark) => landmark.km > totalKm) ?? null;
  const base = reached?.km ?? 0;
  const journey = { reached, next, kmToNext: next ? next.km - totalKm : 0, progressPct: next ? Math.round(((totalKm - base) / (next.km - base)) * 100) : 100 };

  const persona = items.length >= 10 && favoriteDayPart !== null ? {
    title: ["De Ochtendleeuw", "De Lunchlooper", "De Avondvlinder", "De Nachtuil"][favoriteDayPart],
    text: weekendShare >= 0.55 ? "Je loopt het liefst in het weekend." : weekendShare <= 0.25 ? "Je bewaart je kilometers voor de werkweek." : "Je spreidt je kilometers over de hele week.",
  } : null;

  return {
    todayText, totalKm, totalRuns: items.length, totalTimeS, totalElev, runDayCount: runDays.length, firstDay: items[0].day, lastDay: dayText(lastDn), daysSinceLast: today - lastDn,
    avgKmPerRun: totalKm / items.length, avgPace: totalKm > 0 && totalTimeS > 0 ? totalTimeS / 60 / totalKm : null,
    years, comparisons, trend, weekdayRuns, weekdayKm, favoriteWeekday, dayPartRuns, favoriteDayPart, weekendShare, heatmap, heatmapMonths,
    heatmapKm: heatmapDays.reduce((sum, cell) => sum + cell.km, 0), heatmapRunDays: heatmapDays.filter((cell) => cell.km > 0).length,
    streaks: {
      currentDays: currentStreak(runDays, today), longestDays: longestStreak(runDays),
      currentWeeks: currentStreak(weekIdxs, weekIndex(today)), longestWeeks: longestStreak(weekIdxs),
      longestBreak: { days: longestBreak.days, from: dayText(longestBreak.from), to: dayText(longestBreak.to) },
      thisYearRunDays: thisYear.runDays, thisYearShare: daysThisYear > 0 ? thisYear.runDays / daysThisYear : 0,
    },
    records: {
      longest: record(longest), longestTime: record(longestTime), climb: climb.elev > 0 ? record(climb) : null,
      bestDay: bestDay && { day: dayText(Number(bestDay.key)), km: bestDay.km },
      bestWeek: bestWeek && { from: dayText(Number(bestWeek.key) * 7 - 3), km: bestWeek.km },
      bestMonth: bestMonth && { month: String(bestMonth.key), km: bestMonth.km },
    },
    personalRecords: buildPersonalRecords(runs, now), buckets, journey,
    fun: funFacts(items, totalKm, totalTimeS, totalElev),
    persona,
  };
}

export type RunStats = NonNullable<ReturnType<typeof buildRunStats>>;
