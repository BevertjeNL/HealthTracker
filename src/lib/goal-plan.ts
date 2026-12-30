import type { activities, trainingGoals } from "@/db/schema";
import { detectTimedIntervals } from "./interval-session.ts";
import { classifyRun, toAnalysisRun } from "./run-analysis.ts";
import { restDaysAfter } from "./run-prescription.ts";
import { coolDown, repeats, warmUp, watchKm, watchPace, watchTime, type WatchPlan } from "./watch-plan.ts";

export type TrainingGoal = Pick<typeof trainingGoals.$inferSelect, "distanceM" | "raceDate" | "targetPaceSecPerKm" | "name"> & { targetTimeS?: number | null };
type Activity = Pick<typeof activities.$inferSelect, "startDate" | "distanceM" | "movingTimeS" | "avgPaceMinPerKm" | "name"> & Partial<Pick<typeof activities.$inferSelect, "kindOverride" | "raw">>;
export type GoalContext = { recoveryScore: number | null; loadChangePct: number | null; sleepConcern?: boolean; bodyAlert?: "ok" | "let-op" | "stop"; generalAdvice: { label: string; detail: string; coach: string }; lastRunWarning?: { at: Date; reason: string } | null };
export type PlanDay = { date: string; title: string; detail: string; tone: "rest" | "easy" | "quality" | "long" | "race"; status: "planned" | "run-recorded" | "extra-run" | "adjusted"; actualKm: number | null; /** Planned distance of a long run. */ km?: number; /** Why your own runs changed this day. */ note?: string; /** What to type into the Apple Watch. */ watch?: WatchPlan };
export type GoalPlan = { paces: PlanPaces; daysUntilRace: number; preparationStart: string; preparationWeeks: number; phase: "voorbereiding" | "aanloop"; finishTime: string; distanceLabel: string; targetPace: string; level: "basis opbouwen" | "afstand uitbreiden" | "gericht voorbereiden"; assessment: string; evidence: string[]; weeks: Array<{ label: string; days: PlanDay[] }>; raceDay: PlanDay; today: { label: string; detail: string; coach: string }; nextSession: PlanDay | null; last42LongestKm: number; runsPerWeek: number | null };

const DAY_MS = 86_400_000;
export const GOAL_DISTANCES = [{ meters: 5000, label: "5 kilometer" }, { meters: 10000, label: "10 kilometer" }, { meters: 21097, label: "Halve marathon" }] as const;
export const goalDate = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const dateMs = (date: string) => new Date(`${date}T12:00:00Z`).getTime();
export const addDays = (date: string, days: number) => new Date(dateMs(date) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (later: string, earlier: string) => Math.round((dateMs(later) - dateMs(earlier)) / DAY_MS);
export const paceText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
export const finishText = (seconds: number) => { const total = Math.round(seconds); return `${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`; };
export const dateText = (date: string) => new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
/** The total time you typed; races saved before that only have a pace. */
export const raceTimeS = (race: { distanceM: number; targetPaceSecPerKm: number; targetTimeS?: number | null }) => race.targetTimeS ?? Math.round((race.targetPaceSecPerKm * race.distanceM) / 1000);
/** Hours, minutes and seconds from the three form fields; null when a field is not a number. */
export function timeFromParts(hours: unknown, minutes: unknown, seconds: unknown): number | null {
  const part = (value: unknown) => (value == null || value === "" ? 0 : typeof value === "string" && /^\d{1,3}$/.test(value.trim()) ? Number(value.trim()) : null);
  const h = part(hours), m = part(minutes), s = part(seconds);
  if (h == null || m == null || s == null || s > 59 || (h > 0 && m > 59)) return null;
  return h * 3600 + m * 60 + s;
}
export type SavedRace = TrainingGoal & { id: number };
export function upcomingRaces(races: SavedRace[], today: string): SavedRace[] {
  return races.filter((race) => daysBetween(race.raceDate, today) >= 0).sort((a, b) => a.raceDate.localeCompare(b.raceDate) || a.id - b.id);
}
export function preparationWeeks(distanceM: number, longestKm: number, runsPerWeek: number | null): number {
  const base = distanceM >= 20000 ? 12 : distanceM >= 10000 ? 8 : 6;
  const distanceReady = longestKm >= distanceM / 1000 * .65;
  return base + (distanceReady && (runsPerWeek ?? 0) >= 2 ? 0 : 4);
}
const km = (run: Activity) => Math.max(0, run.distanceM ?? 0) / 1000;
const roundHalf = (value: number) => Math.round(value * 2) / 2;
const dayOfWeek = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const RACE_NAME_MAX = 60;
/** Trims, collapses whitespace and drops control characters; empty becomes null. Returns undefined when the name is too long. */
export function cleanRaceName(value: unknown): string | null | undefined {
  if (value == null) return null;
  if (typeof value !== "string") return undefined;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return Array.from(text).length > RACE_NAME_MAX ? undefined : text;
}
export const distanceName = (meters: number) => GOAL_DISTANCES.find((item) => item.meters === meters)?.label ?? `${meters / 1000} kilometer`;
/** The name you gave the event, otherwise its distance. */
export const raceTitle = (race: { name?: string | null; distanceM: number }) => race.name || distanceName(race.distanceM);

export function parseGoalInput(distance: unknown, date: unknown, timeS: number | null, today: string, name: unknown = null): { goal?: TrainingGoal; error?: string } {
  const cleanName = cleanRaceName(name);
  if (cleanName === undefined) return { error: `Houd de naam binnen ${RACE_NAME_MAX} tekens.` };
  const meters = typeof distance === "string" && /^\d+$/.test(distance) ? Number(distance) : NaN;
  if (!GOAL_DISTANCES.some((option) => option.meters === meters)) return { error: "Kies een beschikbare wedstrijdafstand." };
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(dateMs(date)) || new Date(dateMs(date)).toISOString().slice(0, 10) !== date) return { error: "Kies een geldige wedstrijddatum." };
  const remaining = daysBetween(date, today);
  if (remaining < 1 || remaining > 365) return { error: "Kies een datum tussen morgen en een jaar vanaf vandaag." };
  const pace = timeS == null ? NaN : Math.round(timeS / (meters / 1000));
  if (timeS == null || !Number.isInteger(timeS) || pace < 180 || pace > 900) return { error: "Vul een haalbare totale tijd in, bijvoorbeeld 1 uur 55 min." };
  return { goal: { distanceM: meters, raceDate: date, targetPaceSecPerKm: pace, targetTimeS: timeS, name: cleanName } };
}

function raceDetail(distanceKm: number, paceSec: number) {
  const first = Math.max(1, Math.round(distanceKm * (distanceKm >= 20 ? 0.25 : 0.2)));
  const last = Math.max(1, Math.round(distanceKm * 0.2));
  const midEnd = Math.round(distanceKm) - last;
  return `Km 1–${first}: ${paceText(paceSec + 3)}–${paceText(paceSec + 5)}/km, bewust niet sneller. Km ${first + 1}–${midEnd}: ${paceText(paceSec)}/km. Vanaf km ${midEnd + 1}: ${paceText(paceSec - 5)}–${paceText(paceSec)}/km als ademhaling en benen gecontroleerd voelen; zo niet, houd ${paceText(paceSec)}/km vast.`;
}

/** Training paces in seconds per km, all derived from the race pace you are training for. */
export type PlanPaces = { race: number; interval: number; threshold: number; easyFast: number; easySlow: number };
type RaceKey = "5k" | "10k" | "half";
const raceKey = (distanceM: number): RaceKey => (distanceM >= 20000 ? "half" : distanceM >= 9000 ? "10k" : "5k");
// Share of race pace. A half marathon is run slower than 10 km pace, so intervals sit 5% under race pace.
const PACE_FACTORS: Record<RaceKey, { interval: number; threshold: number; easy: [number, number] }> = {
  half: { interval: 0.95, threshold: 0.98, easy: [1.12, 1.22] },
  "10k": { interval: 0.97, threshold: 1.04, easy: [1.17, 1.28] },
  "5k": { interval: 0.97, threshold: 1.08, easy: [1.22, 1.34] },
};
const to5 = (seconds: number) => Math.round(seconds / 5) * 5;
export function planPaces(distanceM: number, paceSec: number): PlanPaces {
  const factor = PACE_FACTORS[raceKey(distanceM)];
  return { race: paceSec, interval: to5(paceSec * factor.interval), threshold: to5(paceSec * factor.threshold), easyFast: to5(paceSec * factor.easy[0]), easySlow: to5(paceSec * factor.easy[1]) };
}

type Reps = { n: number; km: number; rest: number };
const QUALITY: Record<RaceKey, { interval: Reps; threshold: Reps; race: Reps; sharpen: Reps }> = {
  half: { interval: { n: 6, km: 1, rest: 2 }, threshold: { n: 3, km: 2, rest: 2 }, race: { n: 3, km: 3, rest: 3 }, sharpen: { n: 3, km: 1, rest: 2 } },
  "10k": { interval: { n: 6, km: 0.8, rest: 2 }, threshold: { n: 3, km: 1.5, rest: 2 }, race: { n: 3, km: 2, rest: 2 }, sharpen: { n: 4, km: 0.4, rest: 2 } },
  "5k": { interval: { n: 8, km: 0.4, rest: 1 }, threshold: { n: 4, km: 0.8, rest: 2 }, race: { n: 3, km: 1, rest: 2 }, sharpen: { n: 4, km: 0.3, rest: 2 } },
};
/** Long run by weeks before the race: distance, and how many of those kilometres at race pace. */
const LONG: Record<RaceKey, { build: number; four: [number, number]; three: [number, number]; two: [number, number] }> = {
  half: { build: 17, four: [18, 5], three: [18, 8], two: [14, 4] },
  "10k": { build: 12, four: [13, 3], three: [13, 4], two: [10, 3] },
  "5k": { build: 9, four: [10, 2], three: [10, 3], two: [8, 2] },
};
const WARM_KM = 2;
const COOL_KM = 1.5;
const kmText = (value: number) => value.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
const repText = (value: number) => (value < 1 ? `${Math.round(value * 1000)} m` : `${kmText(value)} km`);

/** The same three parts as the race-day text. */
function raceWatch(distanceKm: number, paceSec: number): WatchPlan {
  const first = Math.max(1, Math.round(distanceKm * (distanceKm >= 20 ? 0.25 : 0.2)));
  const last = Math.max(1, Math.round(distanceKm * 0.2));
  const middle = Math.round(distanceKm) - last - first;
  return { name: "Pulse wedstrijd", blocks: [
    repeats(1, { goal: watchKm(first), alert: watchPace(paceSec + 3, paceSec + 5) }),
    repeats(1, { goal: watchKm(middle), alert: watchPace(paceSec - 2, paceSec + 2) }),
    repeats(1, { goal: watchKm(distanceKm - first - middle), alert: watchPace(paceSec - 5, paceSec) }),
  ] };
}

type SessionContext = { level: GoalPlan["level"]; longestKm: number; runsPerWeek: number | null; qualityEligible: boolean; recentRaceAt: string | null; paces: PlanPaces; fewerReps: boolean };
function sessionForDate(date: string, raceDate: string, distanceM: number, paceSec: number, context: SessionContext): PlanDay {
  const until = daysBetween(raceDate, date);
  const weekday = dayOfWeek(date);
  const weeksOut = Math.ceil(until / 7);
  const key = raceKey(distanceM);
  const distanceKm = distanceM / 1000;
  const { paces } = context;
  const easy = `${paceText(paces.easyFast)}–${paceText(paces.easySlow)}/km`;
  const rest: PlanDay = { date, title: "Herstel", detail: "Rust of wandelen.", tone: "rest", status: "planned", actualKm: null };
  const day = (title: string, detail: string, tone: PlanDay["tone"], km?: number, watch?: WatchPlan): PlanDay => ({ date, title, detail, tone, status: "planned", actualKm: null, ...(km == null ? {} : { km }), ...(watch ? { watch } : {}) });
  const around = (seconds: number) => watchPace(seconds - 5, seconds + 5);
  const blocks = (title: string, reps: Reps, paceSecRep: number, why: string) => {
    if (context.fewerReps && until > 7) { reps = { ...reps, n: reps.n - 1 }; why += " Eén herhaling minder dan normaal: je vorige snelle training bleef onder je doeltempo."; }
    const jogKm = ((reps.n - 1) * reps.rest * 60) / paces.easySlow;
    const total = roundHalf(WARM_KM + reps.n * reps.km + jogKm + COOL_KM);
    return day(title, `${kmText(WARM_KM)} km inlopen op ${easy} · ${reps.n} × ${repText(reps.km)} op ${paceText(paceSecRep)}/km met ${reps.rest} min dribbelen · ${kmText(COOL_KM)} km uitlopen. Samen ongeveer ${kmText(total)} km. ${why}`, "quality", undefined, { name: `Pulse ${reps.n}x${repText(reps.km).replace(" ", "")}`, blocks: [warmUp(watchKm(WARM_KM)), repeats(reps.n, { goal: watchKm(reps.km), alert: around(paceSecRep) }, watchTime(reps.rest * 60)), coolDown(watchKm(COOL_KM))] });
  };
  const easyRun = (title: string, km: number, extra: string, strides = 0) => day(title, `${kmText(km)} km rustig op ${easy}.${extra}`, "easy", undefined, strides ? { name: `Pulse rustig + ${strides}x20s`, blocks: [warmUp(watchKm(km)), repeats(strides, { goal: watchTime(20), alert: "Geen" }, watchTime(60))] } : { name: "Pulse rustig", distance: watchKm(km) });

  if (until === 0) return day(GOAL_DISTANCES.find((item) => item.meters === distanceM)?.label ?? "Wedstrijd", raceDetail(distanceKm, paceSec), "race", undefined, raceWatch(distanceKm, paceSec));
  if (until <= 7) {
    if (until === 6) return easyRun("Rustig loslopen", key === "half" ? 6 : 5, " Alleen benen losmaken.");
    if (until === 5 && context.qualityEligible) return blocks("Aanscherpen op wedstrijdtempo", QUALITY[key].sharpen, paces.race, "Doel: het ritme voelen, fris eindigen.");
    if (until === 3) return easyRun("Rustig met versnellingen", key === "half" ? 5 : 4, " Sluit af met 4 × 20 seconden vlot.", 4);
    if (until === 1) return easyRun("Optioneel losmaken", 3, " Volledige rust mag ook.");
    return rest;
  }
  const afterRace = context.recentRaceAt != null && daysBetween(date, context.recentRaceAt) >= 0 && daysBetween(date, context.recentRaceAt) <= 10;
  if (weekday === 0) {
    const [planKm, atPace] = weeksOut === 2 ? LONG[key].two : weeksOut === 3 ? LONG[key].three : weeksOut === 4 ? LONG[key].four : [LONG[key].build, 0];
    // Every fourth week of a long build-up is lighter.
    const wanted = weeksOut > 4 && weeksOut % 4 === 1 ? planKm * 0.75 : planKm;
    const longKm = roundHalf(Math.min(wanted, Math.max(4, context.longestKm + (weeksOut >= 4 ? 1 : 1.5)), afterRace ? distanceKm * 0.65 : wanted));
    const paceKm = afterRace || context.level !== "gericht voorbereiden" ? 0 : Math.min(atPace, Math.floor(longKm * 0.45));
    if (!paceKm) return day("Lange duurloop", `${kmText(longKm)} km op ${easy}. Doel: uithoudingsvermogen; je kunt volledige zinnen spreken.`, "long", longKm, { name: "Pulse lang", distance: watchKm(longKm) });
    const split = weeksOut === 3 && paceKm >= 6;
    // The Watch repeats the recovery after the last block too, so that kilometre comes off the cool-down.
    const watch: WatchPlan = { name: `Pulse lang ${kmText(longKm)}km`, blocks: split
      ? [warmUp(watchKm(longKm - paceKm - 3)), repeats(2, { goal: watchKm(paceKm / 2), alert: around(paces.race) }, watchKm(1)), coolDown(watchKm(1))]
      : [warmUp(watchKm(longKm - paceKm - 1)), repeats(1, { goal: watchKm(paceKm), alert: around(paces.race) }), coolDown(watchKm(1))] };
    const detail = split
      ? `${kmText(longKm - paceKm - 3)} km op ${easy} · 2 × ${kmText(paceKm / 2)} km op ${paceText(paces.race)}/km met 1 km rustig ertussen · 2 km uitlopen. Samen ${kmText(longKm)} km. Doel: wedstrijdtempo op vermoeide benen.`
      : `${kmText(longKm - paceKm - 1)} km op ${easy} · ${kmText(paceKm)} km op ${paceText(paces.race)}/km · 1 km uitlopen. Samen ${kmText(longKm)} km. Doel: wedstrijdtempo op vermoeide benen.`;
    return day("Lange duurloop met wedstrijdtempo", detail, "long", longKm, watch);
  }
  if (weekday === 2) {
    if (!context.qualityEligible) return easyRun("Rustig basiswerk", 5, " Sluit af met 4 × 20 seconden vlot.", 4);
    if (afterRace) return blocks("Soepel tempo na je wedstrijd", { n: 4, km: 0.8, rest: 2 }, paces.race, "Doel: benen weer op gang, geen test.");
    if (context.level === "basis opbouwen") return day("Korte tempoblokken", `10 min inlopen · 6 × 1 min op ${paceText(paces.threshold)}/km met 2 min dribbelen · 10 min uitlopen. Doel: wennen aan snelheid.`, "quality", undefined, { name: "Pulse 6x1min", blocks: [warmUp(watchTime(600)), repeats(6, { goal: watchTime(60), alert: around(paces.threshold) }, watchTime(120)), coolDown(watchTime(600))] });
    const kind = weeksOut === 2 ? "race" : weeksOut % 2 === 1 ? "interval" : "threshold";
    if (kind === "interval") return blocks("Intervaltraining (snelheid)", QUALITY[key].interval, paces.interval, "Doel: sneller dan wedstrijdtempo, elke herhaling even snel.");
    if (kind === "threshold") return blocks("Drempeltraining", QUALITY[key].threshold, paces.threshold, "Doel: hoog tempo langer volhouden.");
    return blocks("Wedstrijdtempo", QUALITY[key].race, paces.race, "Doel: je doeltempo vastzetten.");
  }
  if (weekday === 4) {
    const optional = context.runsPerWeek != null && context.runsPerWeek < 2;
    return easyRun(optional ? "Rustige duurloop (mag vervallen)" : "Rustige duurloop met versnellingen", key === "half" ? 8 : key === "10k" ? 7 : 5, ` Sluit af met 6 × 20 seconden vlot, met 1 min dribbelen.${optional ? " Sla over als drie trainingen in een week te veel zijn." : ""}`, 6);
  }
  return rest;
}

function isIntervalRun(run: Activity) {
  const raw = run.raw && typeof run.raw === "object" && !Array.isArray(run.raw) ? (run.raw as Record<string, unknown>) : {};
  return classifyRun({ name: run.name ?? "", distanceM: run.distanceM ?? 0, kindOverride: run.kindOverride ?? null, workoutType: typeof raw.workout_type === "number" ? raw.workout_type : null, raw }) === "interval";
}

/**
 * The weekday template is only a starting point: after every import the coming days are weighed against what was
 * really run. Sessions already done are dropped, a heavy session moves a day when the legs had no rest, and an
 * easy run is skipped right after another run. Race week (7 days or fewer) is left as it is.
 */
function adaptToRuns(days: PlanDay[], raceDate: string, runs: Activity[], now: Date) {
  const done = runs.filter((run) => run.startDate.getTime() <= now.getTime()).map((run) => ({ run, date: goalDate(run.startDate), km: km(run) }));
  const planned = new Set<string>();
  const ran = (date: string) => planned.has(date) || done.some((item) => item.date === date);
  const within = (date: string, back: number) => done.filter((item) => { const age = daysBetween(date, item.date); return age >= 1 && age <= back; });
  const skip = (day: PlanDay, note: string) => { Object.assign(day, { title: "Herstel", detail: `Rust of wandelen. ${note}.`, tone: "rest", status: "adjusted", km: undefined, watch: undefined, note }); };
  const needsRest = (date: string) => done.some((item) => { const age = daysBetween(date, item.date); return age >= 1 && age < restDaysAfter(toAnalysisRun(item.run as Parameters<typeof toAnalysisRun>[0])); });
  days.forEach((day, index) => {
    if (day.status !== "planned" || day.tone === "rest" || daysBetween(raceDate, day.date) <= 7) return;
    const yesterday = addDays(day.date, -1);
    if (day.tone === "long" && day.km != null && within(day.date, 4).some((item) => item.km >= day.km! * 0.8)) return skip(day, "Je lange duurloop heb je al gelopen");
    if (day.tone === "quality" && within(day.date, 3).some((item) => isIntervalRun(item.run))) return skip(day, "Je snelle training heb je al gedaan");
    if (day.tone === "easy") {
      const runDays = [1, 2, 3, 4, 5, 6].filter((back) => ran(addDays(day.date, -back))).length;
      if (ran(yesterday) || runDays >= 3) return skip(day, ran(yesterday) ? "Je liep de dag ervoor al" : `Je liep al op ${runDays} dagen in zes dagen`);
    } else if (needsRest(day.date) || (day.tone === "quality" && days[index - 1]?.tone === "long" && days[index - 1]?.status === "planned") || (ran(yesterday) && (ran(addDays(day.date, -2)) || done.some((item) => item.date === yesterday && item.km >= 12)))) {
      const next = days[index + 1];
      const why = needsRest(day.date) ? "Je herstelt nog van je laatste zware loop" : ran(addDays(day.date, -2)) ? "Je liep twee dagen achter elkaar" : "Je liep de dag ervoor al ver";
      if (next && !needsRest(next.date) && next.status === "planned" && (next.tone === "rest" || next.tone === "easy") && daysBetween(raceDate, next.date) > 7) {
        const name = day.title.toLowerCase();
        days[index + 1] = { ...day, date: next.date, note: `${why}, dus een dag later` };
        return skip(day, `${why}: de ${name} staat nu op ${dateText(next.date)}`);
      }
      return skip(day, why);
    }
    planned.add(day.date);
  });
}

export function buildGoalPlan(goal: TrainingGoal, runs: Activity[], context: GoalContext, now = new Date()): GoalPlan {
  const today = goalDate(now);
  const daysUntilRace = daysBetween(goal.raceDate, today);
  const recent = runs.filter((run) => run.startDate.getTime() <= now.getTime() && run.startDate.getTime() >= now.getTime() - 42 * DAY_MS);
  const last42LongestKm = recent.reduce((max, run) => Math.max(max, km(run)), 0);
  const runsPerWeek = recent.length >= 3 ? recent.length / 6 : null;
  const distanceKm = goal.distanceM / 1000;
  const paceEvidenceCount = recent.filter((run) => km(run) >= distanceKm * .45 && run.avgPaceMinPerKm != null && run.avgPaceMinPerKm * 60 <= goal.targetPaceSecPerKm + 15).length;
  const recentFullDistance = [...recent].filter((run) => km(run) >= distanceKm * .9 && run.avgPaceMinPerKm != null).sort((a, b) => b.startDate.getTime() - a.startDate.getTime())[0] ?? null;
  const fullDistancePace = recentFullDistance?.avgPaceMinPerKm == null ? null : Math.round(recentFullDistance.avgPaceMinPerKm * 60);
  const sustainedPace = paceEvidenceCount >= 3;
  const paceSupported = sustainedPace || fullDistancePace != null && fullDistancePace <= goal.targetPaceSecPerKm + 15;
  const baseLong = distanceKm >= 20 ? 14 : distanceKm >= 9 ? 9 : 6;
  const moderateLong = distanceKm >= 20 ? 8 : distanceKm >= 9 ? 6 : 4;
  const level: GoalPlan["level"] = recent.length >= 3 && last42LongestKm >= distanceKm * .9 || runsPerWeek != null && runsPerWeek >= 2.5 && last42LongestKm >= baseLong ? "gericht voorbereiden" : recent.length >= 3 && last42LongestKm >= moderateLong ? "afstand uitbreiden" : "basis opbouwen";
  const prepWeeks = preparationWeeks(goal.distanceM, last42LongestKm, runsPerWeek);
  const preparationStart = addDays(goal.raceDate, -prepWeeks * 7);
  const phase: GoalPlan["phase"] = daysUntilRace > prepWeeks * 7 ? "aanloop" : "voorbereiding";
  const qualityEligible = recent.length >= 3 && last42LongestKm >= moderateLong;
  const paces = planPaces(goal.distanceM, goal.targetPaceSecPerKm);
  const recentRace = [...recent].filter((run) => { const raw = run.raw as Record<string, unknown> | null | undefined; return km(run) >= distanceKm * 0.9 && classifyRun({ name: run.name ?? "", distanceM: run.distanceM ?? 0, kindOverride: run.kindOverride ?? null, workoutType: typeof raw?.workout_type === "number" ? raw.workout_type : null, raw: raw ?? {} }) === "race"; }).sort((a, b) => b.startDate.getTime() - a.startDate.getTime())[0] ?? null;
  const recentPacingWarning = context.lastRunWarning && daysBetween(today, goalDate(context.lastRunWarning.at)) >= 0 && daysBetween(today, goalDate(context.lastRunWarning.at)) <= 14 ? context.lastRunWarning : null;
  const baseAssessment = level === "basis opbouwen" ? "Bouw eerst loopritme en afstand op, met korte vlotte blokken." : "Drie vaste momenten per week: dinsdag snelheid (interval, drempel of wedstrijdtempo), donderdag rustig, zondag lang.";
  const assessment = `${baseAssessment} ${recentPacingWarning ? "Je laatste loop liet tempoverlies zien: start de eerste herhaling bewust rustig. " : ""}${paceSupported ? `Je recente runs ondersteunen ${paceText(paces.race)}/km.` : `${paceText(paces.race)}/km heb je in de laatste 6 weken nog niet lang volgehouden. Je doeltijd blijft het streefdoel; haal je een herhaling niet, loop haar dan 5 s/km rustiger en bouw ernaartoe.`}`;
  const evidence = [recent.length >= 3 ? `${(recent.length / 6).toFixed(1).replace(".", ",")} runs per week in de laatste 6 weken` : "Je schema begint met twee vaste loopmomenten per week", `Langste run in 6 weken: ${last42LongestKm.toFixed(1).replace(".", ",")} km`, recentPacingWarning ? "Tempoverlies in de laatste loop: start de tempoblokken rustiger" : recentFullDistance ? "De wedstrijdafstand is al recent gelopen; focus op tempovastheid" : sustainedPace ? "Drie langere runs ondersteunen korte blokken rond het doeltempo" : "Tempoblokken worden op inspanning gestuurd", context.recoveryScore == null ? "Herstel: houd zware en rustige dagen gescheiden" : `Herstel ${context.recoveryScore}/100`, context.loadChangePct == null ? "Weekbelasting: verhoog de omvang niet om trainingen in te halen" : `Laatste 7 dagen ${Math.abs(context.loadChangePct)}% ${context.loadChangePct >= 0 ? "boven" : "onder"} je basis`];
  // Facts from your last fast session: clearly slower than target pace means one repetition less next time.
  const lastFast = runs.filter((run) => run.startDate.getTime() <= now.getTime() && run.startDate.getTime() >= now.getTime() - 21 * DAY_MS).sort((a, b) => b.startDate.getTime() - a.startDate.getTime()).map((run) => detectTimedIntervals((run.raw ?? {}) as Record<string, unknown>)).find((session) => session != null);
  const sessionContext: SessionContext = { level, longestKm: last42LongestKm, runsPerWeek, qualityEligible, recentRaceAt: recentRace ? goalDate(recentRace.startDate) : null, paces, fewerReps: lastFast != null && lastFast.fastPaceSec > paces.race + 5 };
  const allDays: PlanDay[] = [];
  const previewDays = Math.min(366, Math.max(0, daysUntilRace));
  const runDates = new Map<string, Activity[]>();
  for (const run of runs) {
    if (run.startDate.getTime() > now.getTime()) continue;
    const date = goalDate(run.startDate);
    runDates.set(date, [...(runDates.get(date) ?? []), run]);
  }
  for (let offset = 0; offset < previewDays; offset++) {
    const date = addDays(today, offset);
    const day = sessionForDate(date, goal.raceDate, goal.distanceM, goal.targetPaceSecPerKm, sessionContext);
    const actual = runDates.get(date);
    if (actual?.length) { day.status = day.tone === "rest" ? "extra-run" : "run-recorded"; day.actualKm = roundHalf(actual.reduce((sum, run) => sum + km(run), 0)); }
    allDays.push(day);
  }
  adaptToRuns(allDays, goal.raceDate, runs, now);
  // Body signals change today and tomorrow, for every screen that shows the schedule.
  const alert = context.bodyAlert ?? "ok";
  if (alert !== "ok") allDays.slice(0, 2).forEach((day) => {
    if (day.status !== "planned" || day.tone === "rest") return;
    if (alert === "stop") Object.assign(day, { title: "Aangepast: herstel", detail: "Rust of wandelen: je lichaamssignalen wijken duidelijk af.", tone: "rest", status: "adjusted", km: undefined, watch: undefined, note: "Lichaamssignalen wijken af" });
    else if (day.tone === "quality" || day.tone === "long") Object.assign(day, { title: "Rustige duurloop in plaats van zwaar", detail: `5 km rustig op ${paceText(paces.easyFast)}–${paceText(paces.easySlow)}/km.`, tone: "easy", km: undefined, watch: { name: "Pulse rustig", distance: watchKm(5) }, note: "Lichaamssignalen wijken af" });
  });
  const raceDay = sessionForDate(goal.raceDate, goal.raceDate, goal.distanceM, goal.targetPaceSecPerKm, sessionContext);
  const raceActual = runDates.get(goal.raceDate);
  if (raceActual?.length) { raceDay.status = "run-recorded"; raceDay.actualKm = roundHalf(raceActual.reduce((sum, run) => sum + km(run), 0)); }
  const todayDay = allDays[0];
  const general = context.generalAdvice;
  const recoveryOverride = context.recoveryScore != null && context.recoveryScore < 58 || context.loadChangePct != null && context.loadChangePct > 30 || context.sleepConcern === true;
  const lastRunAge = recent.length ? daysBetween(today, goalDate([...recent].sort((a, b) => b.startDate.getTime() - a.startDate.getTime())[0].startDate)) : null;
  const generalRest = lastRunAge != null && lastRunAge <= 1 && /niet nogmaals|rustdag|geen looptraining|herstel boven/i.test(general.label);
  const recentRunWarning = context.lastRunWarning && daysBetween(today, goalDate(context.lastRunWarning.at)) <= 1 && daysBetween(today, goalDate(context.lastRunWarning.at)) >= 0 ? context.lastRunWarning : null;
  let todayAdvice: GoalPlan["today"];
  if (daysUntilRace < 0) todayAdvice = { label: "Stel een nieuw doel in", detail: "Je wedstrijddatum is voorbij.", coach: "Werk je doel bij om een nieuw schema te krijgen." };
  else if (daysUntilRace === 0) todayAdvice = { label: "Wedstrijddag", detail: raceDay.detail, coach: "Je schema is afgerond. Stem het tempo af op hoe je je vandaag voelt." };
  else if (todayDay?.status === "run-recorded" || todayDay?.status === "extra-run") todayAdvice = { label: "Vandaag herstellen", detail: "Je hebt vandaag al gelopen. Wandelen is optioneel.", coach: "De run staat in je schema. De volgende training wordt getoond zodra je hersteld bent." };
  else if (generalRest || ((recoveryOverride || recentRunWarning) && (todayDay?.tone === "quality" || todayDay?.tone === "long"))) {
    todayAdvice = { label: "Herstel krijgt voorrang", detail: generalRest ? general.detail : "Rust of 20–30 min heel rustig wandelen", coach: `${recentRunWarning?.reason ?? (context.sleepConcern ? "Je recente slaap vraagt om een rustige dag." : general.coach)} De geplande zware sessie schuift niet automatisch naar morgen.` };
    if (todayDay && todayDay.tone !== "rest") { todayDay.status = "adjusted"; todayDay.title = "Aangepast: herstel"; todayDay.detail = todayAdvice.detail; todayDay.tone = "rest"; todayDay.watch = undefined; }
  } else if (todayDay?.tone === "rest") todayAdvice = { label: "Vandaag herstel", detail: todayDay.detail, coach: "Deze rustdag is onderdeel van je schema richting de wedstrijd." };
  else todayAdvice = { label: todayDay.title, detail: todayDay.detail, coach: todayDay.tone === "quality" ? "Houd de eerste herhaling gecontroleerd. De laatste moet even goed gaan; zo train je tempo zonder jezelf leeg te lopen." : todayDay.tone === "long" ? "Loop op een tempo waarop je volledige zinnen kunt spreken. De lange loop traint volhouden, niet racen." : "Dit is een rustige training die je klaar maakt voor de volgende tempoprikkel." };
  const nextSession = allDays.find((day) => day.date > today && day.tone !== "rest" && day.status === "planned") ?? (daysUntilRace >= 0 ? raceDay : null);
  const weeks = Array.from({ length: Math.ceil(allDays.length / 7) }, (_, index) => ({ label: `Week ${index + 1}`, days: allDays.slice(index * 7, index * 7 + 7) }));
  return { paces, daysUntilRace, preparationStart, preparationWeeks: prepWeeks, phase, finishTime: finishText(raceTimeS(goal)), distanceLabel: GOAL_DISTANCES.find((item) => item.meters === goal.distanceM)?.label ?? `${distanceKm.toFixed(1)} km`, targetPace: paceText(goal.targetPaceSecPerKm), level, assessment, evidence, weeks, raceDay, today: todayAdvice, nextSession, last42LongestKm, runsPerWeek };
}
