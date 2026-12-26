import type { activities, trainingGoals } from "@/db/schema";
import { classifyRun } from "./run-analysis.ts";

export type TrainingGoal = Pick<typeof trainingGoals.$inferSelect, "distanceM" | "raceDate" | "targetPaceSecPerKm" | "name"> & { targetTimeS?: number | null };
type Activity = Pick<typeof activities.$inferSelect, "startDate" | "distanceM" | "movingTimeS" | "avgPaceMinPerKm" | "name"> & Partial<Pick<typeof activities.$inferSelect, "kindOverride" | "raw">>;
export type GoalContext = { recoveryScore: number | null; loadChangePct: number | null; sleepConcern?: boolean; generalAdvice: { label: string; detail: string; coach: string }; lastRunWarning?: { at: Date; reason: string } | null };
export type PlanDay = { date: string; title: string; detail: string; tone: "rest" | "easy" | "quality" | "long" | "race"; status: "planned" | "run-recorded" | "extra-run" | "adjusted"; actualKm: number | null; /** Planned distance of a long run. */ km?: number; /** Why your own runs changed this day. */ note?: string };
export type GoalPlan = { daysUntilRace: number; preparationStart: string; preparationWeeks: number; phase: "voorbereiding" | "aanloop"; finishTime: string; distanceLabel: string; targetPace: string; level: "basis opbouwen" | "afstand uitbreiden" | "gericht voorbereiden"; assessment: string; evidence: string[]; weeks: Array<{ label: string; days: PlanDay[] }>; raceDay: PlanDay; today: { label: string; detail: string; coach: string }; nextSession: PlanDay | null; last42LongestKm: number; runsPerWeek: number | null };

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

type SessionContext = { level: GoalPlan["level"]; longestKm: number; runsPerWeek: number | null; paceSupported: boolean; sustainedPace: boolean; qualityEligible: boolean; recentFullDistanceAt: string | null; trainingPaceSec: number };
function sessionForDate(date: string, raceDate: string, distanceM: number, paceSec: number, context: SessionContext): PlanDay {
  const until = daysBetween(raceDate, date);
  const weekday = dayOfWeek(date);
  const pace = paceText(paceSec);
  const trainingPace = paceText(context.trainingPaceSec);
  const distanceKm = distanceM / 1000;
  const maxLong = distanceKm >= 20 ? 18 : distanceKm >= 9 ? 13 : 10;
  const hasBase = context.level !== "basis opbouwen";
  const ready = context.level === "gericht voorbereiden";
  const recentRaceRecovery = context.recentFullDistanceAt != null && daysBetween(date, context.recentFullDistanceAt) <= 10 && daysBetween(date, context.recentFullDistanceAt) >= 0;
  const baseLongKm = roundHalf(Math.min(maxLong, Math.max(4, context.longestKm + (until >= 22 ? 1 : 1.5))));
  const longKm = recentRaceRecovery ? roundHalf(Math.min(baseLongKm, distanceKm >= 20 ? 12 : distanceKm * .65)) : baseLongKm;
  const rest: PlanDay = { date, title: "Herstel", detail: "Rust of wandelen.", tone: "rest", status: "planned", actualKm: null };
  if (until === 0) return { date, title: GOAL_DISTANCES.find((item) => item.meters === distanceM)?.label ?? "Wedstrijd", detail: raceDetail(distanceKm, paceSec), tone: "race", status: "planned", actualKm: null };
  if (until <= 7) {
    if (until === 6) return { date, title: "Rustig loslopen", detail: "30–35 min op praattempo. Houd de benen fris.", tone: "easy", status: "planned", actualKm: null };
    if (until === 4 && context.qualityEligible) return { date, title: "Korte doeltempo-prikkel", detail: `10 min rustig inlopen · 2 × 4 min rond ${trainingPace}/km met 3 min heel rustig dribbelen · 10 min uitlopen. Je moet na elk blok nog een blok kunnen doen.`, tone: "quality", status: "planned", actualKm: null };
    if (until === 2) return { date, title: "Optioneel losmaken", detail: "15–20 min heel rustig of volledige rust als je beter herstelt.", tone: "easy", status: "planned", actualKm: null };
    return rest;
  }
  if (weekday === 0) {
    if (until <= 14) return { date, title: "Kortere lange duur", detail: `${roundHalf(Math.min(longKm, Math.max(6, context.longestKm * .7), distanceKm >= 20 ? 12 : 9))} km rustig: je kunt volledige zinnen spreken. De omvang neemt nu af richting je race.`, km: roundHalf(Math.min(longKm, Math.max(6, context.longestKm * .7), distanceKm >= 20 ? 12 : 9)), tone: "long", status: "planned", actualKm: null };
    return { date, title: recentRaceRecovery ? "Herstellende lange duur" : "Lange duurloop", detail: `${longKm} km rustig: je kunt volledige zinnen spreken. ${recentRaceRecovery ? "Je liep kort geleden al ongeveer de wedstrijdafstand; voeg nu geen tweede zware lange loop toe." : "Loop het laatste deel niet sneller om een doeltempo te bewijzen."}`, km: longKm, tone: "long", status: "planned", actualKm: null };
  }
  if (weekday === 2) return { date, title: context.runsPerWeek != null && context.runsPerWeek < 2 ? "Optionele rustige loop" : "Rustige duurloop", detail: `${ready && (context.runsPerWeek ?? 0) >= 2 ? "40–50" : "25–35"} min op praattempo: je kunt volledige zinnen spreken. ${context.runsPerWeek != null && context.runsPerWeek < 2 ? "Sla deze extra loop over als drie trainingen deze week te veel zijn." : "Bewaar je snelheid voor de tempotraining."}`, tone: "easy", status: "planned", actualKm: null };
  if (weekday === 4) {
    if (!context.qualityEligible) return { date, title: "Rustig basiswerk", detail: "30–35 min op praattempo. Eindig met 4 × 20 seconden vlot maar ontspannen, telkens met 1 minuut wandelen of dribbelen.", tone: "easy", status: "planned", actualKm: null };
    if (recentRaceRecovery) return { date, title: "Soepel tempo hervatten", detail: "10 min rustig inlopen · 4 × 3 min vlot maar ontspannen, met 3 min rustig dribbelen · 10 min uitlopen. Dit is geen test of wedstrijd.", tone: "quality", status: "planned", actualKm: null };
    if (!hasBase) return { date, title: "Korte tempoblokken", detail: "10 min rustig inlopen · 6 × 1 min stevig maar ontspannen, met 2 min wandelen of dribbelen · 10 min uitlopen. Houd elke herhaling even vlot.", tone: "quality", status: "planned", actualKm: null };
    if (until <= 14) return { date, title: "Beheerst tempogevoel", detail: `10 min rustig inlopen · 2 × 6 min rond ${trainingPace}/km met 3 min heel rustig dribbelen · 10 min uitlopen.`, tone: "quality", status: "planned", actualKm: null };
    return { date, title: context.paceSupported && context.sustainedPace && ready ? "Doeltempo oefenen" : "Doeltempo verkennen", detail: context.paceSupported && context.sustainedPace && ready ? `12 min rustig inlopen · 3 × 8 min rond ${trainingPace}/km met 3 min dribbelen · 10 min uitlopen. Houd het laatste blok even sterk als het eerste.` : context.paceSupported ? `10 min rustig inlopen · 2 × 8 min rond ${trainingPace}/km met 3 min dribbelen · 10 min uitlopen. Houd het tweede blok even sterk als het eerste.` : `10 min rustig inlopen · 2 × 6 min stevig maar controleerbaar, met 3 min dribbelen · 10 min uitlopen. ${pace}/km is nu geen verplichting.`, tone: "quality", status: "planned", actualKm: null };
  }
  if (weekday === 6 && ready && context.runsPerWeek != null && context.runsPerWeek >= 3.5 && until > 14) return { date, title: "Optionele herstelrun", detail: "20–30 min zeer rustig. Laat weg als je benen zwaar zijn.", tone: "easy", status: "planned", actualKm: null };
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
  const skip = (day: PlanDay, note: string) => { Object.assign(day, { title: "Herstel", detail: `Rust of wandelen. ${note}.`, tone: "rest", status: "adjusted", km: undefined, note }); };
  days.forEach((day, index) => {
    if (day.status !== "planned" || day.tone === "rest" || daysBetween(raceDate, day.date) <= 7) return;
    const yesterday = addDays(day.date, -1);
    if (day.tone === "long" && day.km != null && within(day.date, 4).some((item) => item.km >= day.km! * 0.8)) return skip(day, "Je lange duurloop heb je al gelopen");
    if (day.tone === "quality" && within(day.date, 3).some((item) => isIntervalRun(item.run))) return skip(day, "Je snelle training heb je al gedaan");
    if (day.tone === "easy") {
      const runDays = [1, 2, 3, 4, 5, 6].filter((back) => ran(addDays(day.date, -back))).length;
      if (ran(yesterday) || runDays >= 3) return skip(day, ran(yesterday) ? "Je liep de dag ervoor al" : `Je liep al op ${runDays} dagen in zes dagen`);
    } else if (ran(yesterday) && (ran(addDays(day.date, -2)) || done.some((item) => item.date === yesterday && item.km >= 12))) {
      const next = days[index + 1];
      const why = ran(addDays(day.date, -2)) ? "Je liep twee dagen achter elkaar" : "Je liep de dag ervoor al ver";
      if (next && next.status === "planned" && (next.tone === "rest" || next.tone === "easy") && daysBetween(raceDate, next.date) > 7) {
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
  const trainingPaceSec = Math.max(goal.targetPaceSecPerKm, fullDistancePace ?? goal.targetPaceSecPerKm);
  const recentPacingWarning = context.lastRunWarning && daysBetween(today, goalDate(context.lastRunWarning.at)) >= 0 && daysBetween(today, goalDate(context.lastRunWarning.at)) <= 14 ? context.lastRunWarning : null;
  const baseAssessment = recentFullDistance ? "Je hebt de wedstrijdafstand recent gelopen. Meer afstand bewijzen is nu niet je prioriteit: oefen één keer per week een gelijkmatig tempo en herstel goed tussen de sessies." : level === "gericht voorbereiden" ? "Je recente duurloop en regelmaat geven ruimte voor één gerichte tempotraining per week naast een rustige lange loop." : level === "afstand uitbreiden" ? "Je kunt een gecontroleerde tempotraining per week doen. Bouw de lange loop stapsgewijs op en maak de extra rustige loop optioneel." : "Bouw eerst loopritme en afstand op. Korte vlotte stukjes mogen, maar een lang blok op wedstrijdtempo is nu geen goed idee.";
  const assessment = `${baseAssessment} ${recentPacingWarning ? "Je laatste loop liet tempoverlies zien: oefen een rustigere start en maak het laatste tempoblok even sterk als het eerste." : paceSupported ? `Gebruik ongeveer ${paceText(trainingPaceSec)}/km als startpunt voor korte tempoblokken, niet als plicht voor elke training.` : "Loop tempoblokken op gevoel: stevig maar controleerbaar, zodat het laatste blok even goed gaat als het eerste."}`;
  const evidence = [recent.length >= 3 ? `${(recent.length / 6).toFixed(1).replace(".", ",")} runs per week in de laatste 6 weken` : "Je schema begint met twee vaste loopmomenten per week", `Langste run in 6 weken: ${last42LongestKm.toFixed(1).replace(".", ",")} km`, recentPacingWarning ? "Tempoverlies in de laatste loop: start de tempoblokken rustiger" : recentFullDistance ? "De wedstrijdafstand is al recent gelopen; focus op tempovastheid" : sustainedPace ? "Drie langere runs ondersteunen korte blokken rond het doeltempo" : "Tempoblokken worden op inspanning gestuurd", context.recoveryScore == null ? "Herstel: houd zware en rustige dagen gescheiden" : `Herstel ${context.recoveryScore}/100`, context.loadChangePct == null ? "Weekbelasting: verhoog de omvang niet om trainingen in te halen" : `Laatste 7 dagen ${Math.abs(context.loadChangePct)}% ${context.loadChangePct >= 0 ? "boven" : "onder"} je basis`];
  const sessionContext: SessionContext = { level, longestKm: last42LongestKm, runsPerWeek, paceSupported, sustainedPace, qualityEligible, recentFullDistanceAt: recentFullDistance ? goalDate(recentFullDistance.startDate) : null, trainingPaceSec };
  const allDays: PlanDay[] = [];
  const previewDays = phase === "aanloop" ? 0 : Math.min(28, Math.max(0, daysUntilRace));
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
  else if (phase === "aanloop") todayAdvice = { label: "Nog geen wedstrijdschema", detail: `Gerichte voorbereiding start op ${dateText(preparationStart)}.`, coach: "Loop nu volgens je gewone ritme en herstel. Je hoeft nog geen doeltempo of extra kilometers af te dwingen." };
  else if (todayDay?.status === "run-recorded" || todayDay?.status === "extra-run") todayAdvice = { label: "Vandaag herstellen", detail: "Je hebt vandaag al gelopen. Wandelen is optioneel.", coach: "De run staat in je schema. De volgende training wordt getoond zodra je hersteld bent." };
  else if (generalRest || ((recoveryOverride || recentRunWarning) && (todayDay?.tone === "quality" || todayDay?.tone === "long"))) {
    todayAdvice = { label: "Herstel krijgt voorrang", detail: generalRest ? general.detail : "Rust of 20–30 min heel rustig wandelen", coach: `${recentRunWarning?.reason ?? (context.sleepConcern ? "Je recente slaap vraagt om een rustige dag." : general.coach)} De geplande zware sessie schuift niet automatisch naar morgen.` };
    if (todayDay && todayDay.tone !== "rest") { todayDay.status = "adjusted"; todayDay.title = "Aangepast: herstel"; todayDay.detail = todayAdvice.detail; todayDay.tone = "rest"; }
  } else if (todayDay?.tone === "rest") todayAdvice = { label: "Vandaag herstel", detail: todayDay.detail, coach: "Deze rustdag is onderdeel van je schema richting de wedstrijd." };
  else todayAdvice = { label: todayDay.title, detail: todayDay.detail, coach: todayDay.tone === "quality" ? "Houd de eerste herhaling gecontroleerd. De laatste moet even goed gaan; zo train je tempo zonder jezelf leeg te lopen." : todayDay.tone === "long" ? "Loop op een tempo waarop je volledige zinnen kunt spreken. De lange loop traint volhouden, niet racen." : "Dit is een rustige training die je klaar maakt voor de volgende tempoprikkel." };
  const nextSession = phase === "aanloop" ? null : (allDays.find((day) => day.date > today && day.tone !== "rest" && day.status === "planned") ?? (daysUntilRace >= 0 ? raceDay : null));
  const weeks = Array.from({ length: Math.ceil(allDays.length / 7) }, (_, index) => ({ label: `Week ${index + 1}`, days: allDays.slice(index * 7, index * 7 + 7) }));
  return { daysUntilRace, preparationStart, preparationWeeks: prepWeeks, phase, finishTime: finishText(raceTimeS(goal)), distanceLabel: GOAL_DISTANCES.find((item) => item.meters === goal.distanceM)?.label ?? `${distanceKm.toFixed(1)} km`, targetPace: paceText(goal.targetPaceSecPerKm), level, assessment, evidence, weeks, raceDay, today: todayAdvice, nextSession, last42LongestKm, runsPerWeek };
}
