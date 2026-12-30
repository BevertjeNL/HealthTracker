import type { BodyAlert, HealthKey, HealthTrend, LoadBalance, ResponseProfile, RunLoad, WeekPoint } from "./training-health.ts";
import { buildWeightPeriods, latestWeight } from "./weight-periods.ts";
import type { ChartPoint } from "./chart-range.ts";

// Pure analyse met tips voor herstel, gewicht en je runs. Alles is regelgebaseerd en toont
// een getal of oordeel alleen als er minimaal 3 meetpunten achter zitten (zie CLAUDE.md).

export type AdviceTone = "good" | "warning" | "critical" | "neutral";
export type AdviceCard = {
  title: string;
  verdict: string;
  tone: AdviceTone;
  /** De cijfers zelf, zonder toelichting. */
  facts: Fact[];
  /** Alleen wat je moet doen als er iets te doen is. Maximaal twee. */
  tips: string[];
  /** Er is nog geen data; het dashboard toont de kaart dan niet. */
  empty?: boolean;
};
export type Fact = { label: string; value: string };

const nl = (value: number, digits = 1) => value.toLocaleString("nl-NL", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const DAY_MS = 86_400_000;
const dayMs = (date: string) => new Date(`${date}T12:00:00Z`).getTime();
const daysApart = (later: string, earlier: string) => Math.round((dayMs(later) - dayMs(earlier)) / DAY_MS);
const addDays = (date: string, days: number) => new Date(dayMs(date) + days * DAY_MS).toISOString().slice(0, 10);

/* ---------- herstel ---------- */

export type RecoveryAdviceInput = {
  trends: Pick<Record<HealthKey, HealthTrend>, "hrvMs" | "restingHeartRate">;
  balance: LoadBalance;
  alert: BodyAlert;
  response: ResponseProfile;
  healthAgeDays: number | null;
  daysSinceLastRun: number | null;
};

const signed = (value: number, digits = 0) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${nl(Math.abs(value), digits)}`;

function swing(trend: HealthTrend, label: string, unit: string): Fact | null {
  if (trend.current == null || trend.baseline == null || trend.deltaPct == null) return null;
  return { label, value: `${nl(trend.current, 0)} ${unit} (${signed(trend.deltaPct)}%)` };
}

export function buildRecoveryAdvice(input: RecoveryAdviceInput): AdviceCard {
  const { trends, balance, alert, response, healthAgeDays } = input;
  const hrv = swing(trends.hrvMs, "HRV", "ms");
  const rhr = swing(trends.restingHeartRate, "Rusthartslag", "bpm");
  if (!hrv && !rhr) {
    return { title: "Herstel", verdict: "Nog geen herstelbeeld", tone: "neutral", facts: [], tips: ["Stuur Apple Health door; na vijf metingen heb je een basislijn."], empty: true };
  }
  const facts: Fact[] = [hrv, rhr].filter((item): item is Fact => item != null);
  if (balance.ratio != null) facts.push({ label: "7 dagen t.o.v. normaal", value: `${nl(balance.ratio, 2)}×` });
  if (response.enough && response.recoveryDays != null) facts.push({ label: "Herstel na zwaar", value: `${nl(response.recoveryDays, 0)} ${response.recoveryDays === 1 ? "dag" : "dagen"}` });
  if (healthAgeDays != null && healthAgeDays >= 3) facts.push({ label: "Gemeten", value: `${healthAgeDays} dagen oud` });

  let tone: AdviceTone = "good";
  let verdict = "Goed hersteld";
  if (alert.level === "stop") { tone = "critical"; verdict = "Neem rust"; }
  else if (alert.level === "let-op") { tone = "warning"; verdict = "Houd het rustig"; }
  else if (balance.tone === "critical") { tone = "warning"; verdict = "Belasting hoog"; }
  else if (balance.tone === "warning" && (balance.ratio ?? 1) > 1) { tone = "warning"; verdict = "Boven je normale week"; }

  const tips: string[] = [];
  if (alert.level === "stop") tips.push("Geen intensiteit: wandelen of rust.");
  else if (alert.level === "let-op") tips.push("Vandaag hooguit 40 min rustig.");
  else if (balance.tone === "critical" || (balance.ratio ?? 1) > 1.3) tips.push("Twee dagen rustig of niet lopen.");
  else if (balance.ratio != null && balance.ratio < 0.7) tips.push("Bouw op met maximaal 10% meer km per week.");
  return { title: "Herstel", verdict, tone, facts, tips };
}

/* ---------- gewicht ---------- */

export type WeightAdviceInput = {
  points: ChartPoint[];
  today: string;
  /** Gemiddelde weekkilometers van de laatste 4 weken, null als onbekend. */
  weeklyKm: number | null;
  /** True als HRV of rusthartslag duidelijk verkeerd uitslaan. */
  recoveryWarning: boolean;
};

export function buildWeightAdvice(input: WeightAdviceInput): AdviceCard {
  const { points, today, weeklyKm, recoveryWarning } = input;
  const latest = latestWeight(points);
  if (!latest) return { title: "Gewicht", verdict: "Nog geen gewicht", tone: "neutral", facts: [], tips: ["Stuur je gewicht mee met Apple Health."], empty: true };
  const age = daysApart(today, latest.date);
  const facts: Fact[] = [{ label: age >= 1 ? `${age} ${age === 1 ? "dag" : "dagen"} geleden` : "Vandaag", value: `${nl(latest.value)} kg` }];
  const four = buildWeightPeriods(points, today, 4);
  const twelve = buildWeightPeriods(points, today, 12);
  const picked = four.deltaKg != null ? four : twelve.deltaKg != null ? twelve : null;

  if (!picked || picked.recent == null || picked.previous == null || picked.deltaKg == null) {
    if (four.recent != null) facts.push({ label: "Gem. 4 weken", value: `${nl(four.recent.average)} kg` });
    return { title: "Gewicht", verdict: "Nog geen trend", tone: "neutral", facts, tips: ["Weeg 3 tot 4 keer per week."] };
  }

  const perWeek = picked.deltaKg / (picked.weeks * 1.5);
  facts.push({ label: `Gem. ${picked.weeks} weken`, value: `${nl(picked.recent.average)} kg` });
  facts.push({ label: "T.o.v. ervoor", value: `${signed(picked.deltaKg, 1)} kg` });
  if (picked.direction !== "stable") facts.push({ label: "Per week", value: `${signed(perWeek, 2)} kg` });

  let tone: AdviceTone = "good";
  let verdict = "Gewicht stabiel";
  if (picked.direction === "lower") {
    verdict = perWeek < -0.5 ? "Je valt snel af" : "Daalt rustig";
    tone = perWeek < -0.5 ? "warning" : "good";
  } else if (picked.direction === "higher") {
    verdict = perWeek > 0.4 ? "Loopt snel op" : "Loopt langzaam op";
    tone = perWeek > 0.4 ? "warning" : "neutral";
  }

  const tips: string[] = [];
  if (age >= 14) tips.push("Weeg weer: deze trend is verouderd.");
  if (picked.direction === "lower" && (perWeek < -0.5 || (recoveryWarning && perWeek < -0.3)) && weeklyKm != null && weeklyKm >= 20) tips.push("Eet genoeg koolhydraten rond je runs; maximaal 0,5 kg per week eraf.");
  return { title: "Gewicht", verdict, tone, facts, tips };
}

/* ---------- je runs ---------- */

export type RunAdviceInput = {
  loads: RunLoad[];
  weeks: WeekPoint[];
  fitness: { tone: "good" | "warning" | "unknown"; label: string; detail: string };
  today: string;
};

export function buildRunAdvice(input: RunAdviceInput): AdviceCard {
  const { loads, weeks, fitness, today } = input;
  const since = addDays(today, -27);
  const last28 = loads.filter((run) => run.day >= since && run.day <= today);
  const recentWeeks = weeks.slice(-4);
  const previousWeeks = weeks.slice(-8, -4);
  const km4 = recentWeeks.reduce((sum, week) => sum + week.km, 0);
  const kmPrev = previousWeeks.reduce((sum, week) => sum + week.km, 0);
  const runsPrev = previousWeeks.reduce((sum, week) => sum + week.runs, 0);
  if (last28.length < 3) {
    return { title: "Je runs", verdict: "Te weinig runs voor een oordeel", tone: "neutral", facts: [{ label: "Runs in 4 weken", value: String(last28.length) }], tips: ["Loop 2 tot 3 keer per week rustig."] };
  }
  const perWeek = km4 / 4;
  const facts: Fact[] = [{ label: "Runs in 4 weken", value: String(last28.length) }, { label: "Per week", value: `${nl(perWeek, 0)} km` }];
  const growth = runsPrev >= 3 && kmPrev > 0 ? Math.round(((km4 - kmPrev) / kmPrev) * 100) : null;
  if (growth != null) facts.push({ label: "T.o.v. ervoor", value: `${signed(growth)}%` });
  const minutes = (kinds: string[]) => last28.filter((run) => kinds.includes(run.kind)).reduce((sum, run) => sum + run.minutes, 0);
  const totalMin = last28.reduce((sum, run) => sum + run.minutes, 0);
  const hardShare = totalMin > 0 ? minutes(["interval", "race"]) / totalMin : 0;
  const hardRuns = last28.filter((run) => run.kind === "interval" || run.kind === "race").length;
  if (totalMin > 0) facts.push({ label: "Rustig / snel", value: `${Math.round((1 - hardShare) * 100)} / ${Math.round(hardShare * 100)}%` });
  const longest = Math.max(...last28.map((run) => run.km));
  facts.push({ label: "Langste", value: `${nl(longest)} km` });

  let tone: AdviceTone = fitness.tone === "good" ? "good" : fitness.tone === "warning" ? "warning" : "neutral";
  let verdict = fitness.tone === "good" ? "Je loopt goed" : fitness.tone === "warning" ? "Let op je opbouw" : "Stabiel ritme";
  if (growth != null && growth > 30) { tone = "warning"; verdict = "Je bouwt snel op"; }
  else if (hardShare > 0.35) { tone = "warning"; verdict = "Je loopt te vaak hard"; }

  const tips: string[] = [];
  if (growth != null && growth > 15) tips.push("Stijg maximaal 10% per week.");
  if (hardShare > 0.3) tips.push("Maak je rustige runs echt rustig.");
  if (hardRuns === 0 && last28.length >= 8) tips.push("1× per week tempo of interval, 20 tot 30 min.");
  if (last28.length / 4 < 2.5 || (perWeek > 0 && longest / perWeek > 0.5)) tips.push("Voeg een derde rustige run toe.");
  return { title: "Je runs", verdict, tone, facts, tips: tips.slice(0, 2) };
}

/* ---------- alles in één keer voor de pagina's ---------- */

type TrainingHealthResult = ReturnType<typeof import("./training-health.ts").buildTrainingHealth>;

/** Eén bron voor dashboard, Lichaam en Runs, zodat dezelfde cijfers overal hetzelfde advies geven. */
export function buildAdviceSet(body: TrainingHealthResult, weightPoints: ChartPoint[], lastRunDay: string | null) {
  const weeklyKm = body.weeks.slice(-4).reduce((sum, week) => sum + week.km, 0) / 4;
  return {
    recovery: buildRecoveryAdvice({ trends: body.trends, balance: body.balance, alert: body.alert, response: body.response, healthAgeDays: body.healthAgeDays, daysSinceLastRun: lastRunDay ? daysApart(body.today, lastRunDay) : null }),
    weight: buildWeightAdvice({ points: weightPoints, today: body.today, weeklyKm: weeklyKm > 0 ? weeklyKm : null, recoveryWarning: body.alert.level !== "ok" }),
    runs: buildRunAdvice({ loads: body.loads, weeks: body.weeks, fitness: body.fitness.verdict, today: body.today }),
  };
}
