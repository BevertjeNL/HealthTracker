import type { BodyAlert, HealthKey, HealthTrend, LoadBalance, ResponseProfile, RunLoad, WeekPoint } from "./training-health.ts";
import { buildWeightPeriods, latestWeight, MIN_PERIOD_SAMPLES } from "./weight-periods.ts";
import type { ChartPoint } from "./chart-range.ts";

// Pure analyse met tips voor herstel, gewicht en je runs. Alles is regelgebaseerd en toont
// een getal of oordeel alleen als er minimaal 3 meetpunten achter zitten (zie CLAUDE.md).

export type AdviceTone = "good" | "warning" | "critical" | "neutral";
export type AdviceCard = {
  title: string;
  verdict: string;
  tone: AdviceTone;
  /** Wat de cijfers zeggen, in gewone zinnen. */
  analysis: string[];
  /** Wat je ermee doet. Maximaal drie. */
  tips: string[];
};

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

function swing(trend: HealthTrend, name: string, unit: string, higherIsGood: boolean): string | null {
  if (trend.current == null || trend.baseline == null || trend.deltaPct == null) return null;
  const size = trend.severity === "strong" ? "duidelijk" : trend.severity === "mild" ? "licht" : null;
  const where = trend.deltaPct >= 0 ? "boven" : "onder";
  const base = `${name} ${nl(trend.current, 0)} ${unit}, ${nl(Math.abs(trend.deltaPct), 0)}% ${where} je basis van ${nl(trend.baseline, 0)} ${unit}`;
  if (!size) return `${base}. Dat valt binnen je normale schommeling.`;
  const good = higherIsGood ? trend.deltaPct > 0 : trend.deltaPct < 0;
  return `${base}. Dat is ${size} ${good ? "beter" : "slechter"} dan normaal.`;
}

export function buildRecoveryAdvice(input: RecoveryAdviceInput): AdviceCard {
  const { trends, balance, alert, response, healthAgeDays, daysSinceLastRun } = input;
  const hrv = swing(trends.hrvMs, "HRV", "ms", true);
  const rhr = swing(trends.restingHeartRate, "Rusthartslag", "bpm", false);
  if (!hrv && !rhr) {
    return {
      title: "Herstel",
      verdict: "Nog geen herstelbeeld",
      tone: "neutral",
      analysis: ["Er is geen recente HRV of rusthartslag met een eigen basislijn. Daarvoor zijn minimaal vijf metingen nodig."],
      tips: ["Laat je iPhone-automation Apple Health doorsturen. Na een week heb je een persoonlijke basislijn."],
    };
  }
  const analysis: string[] = [];
  if (healthAgeDays != null && healthAgeDays >= 3) analysis.push(`Je laatste Health-meting is ${healthAgeDays} dagen oud. Lees dit als een momentopname van toen.`);
  if (hrv) analysis.push(hrv);
  if (rhr) analysis.push(rhr);
  if (balance.ratio != null) analysis.push(`Je laatste 7 dagen zijn ${nl(balance.ratio, 2)}× je normale week. ${balance.label}.`);
  if (response.enough && response.summary) analysis.push(response.summary);

  let tone: AdviceTone = "good";
  let verdict = "Je herstel ziet er goed uit";
  if (alert.level === "stop") { tone = "critical"; verdict = "Neem rust"; }
  else if (alert.level === "let-op") { tone = "warning"; verdict = "Houd het rustig"; }
  else if (balance.tone === "critical") { tone = "warning"; verdict = "Je belasting is hoog"; }
  else if (balance.tone === "warning" && (balance.ratio ?? 1) > 1) { tone = "warning"; verdict = "Je zit boven je normale week"; }

  const tips: string[] = [];
  if (alert.level === "stop") tips.push("Sla intensiteit over. Wandelen of rust. Voel je je ziek, train dan pas weer als je rusthartslag terug is op je basis.");
  else if (alert.level === "let-op") tips.push("Loop vandaag hooguit rustig op gesprekstempo, 40 minuten of korter. Kijk morgen opnieuw: twee dagen op rij afwijkend is een rustdag.");
  else if (balance.tone === "critical" || ((balance.ratio ?? 1) > 1.3)) tips.push("Houd de komende twee dagen rustig of lopen laten. Daarna pak je het schema weer op.");
  else if (balance.ratio != null && balance.ratio < 0.7) tips.push("Je belasting is laag. Bouw rustig op met maximaal 10% meer kilometers per week.");
  else tips.push(daysSinceLastRun != null && daysSinceLastRun === 0 ? "Je lichaam kan de belasting aan. Houd morgen een rustige dag, dan pakt het herstel het beste uit." : "Je lichaam kan de belasting aan. Als er een kwaliteitsrun in je schema staat, is dit een goed moment.");
  if (response.enough && response.recoveryDays != null) tips.push(`Na een zware run heeft jouw lichaam gemiddeld ${nl(response.recoveryDays, 0)} ${response.recoveryDays === 1 ? "dag" : "dagen"} nodig. Plan je harde dagen daarop.`);
  tips.push("Kijk naar het gemiddelde van een week, niet naar één ochtend. HRV schommelt per dag flink.");
  return { title: "Herstel", verdict, tone, analysis, tips: tips.slice(0, 3) };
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
  if (!latest) {
    return { title: "Gewicht", verdict: "Nog geen gewicht", tone: "neutral", analysis: ["Er zijn nog geen gewichtsmetingen ontvangen."], tips: ["Stuur je gewicht mee in de Apple Health-automation, of weeg een paar keer per week op hetzelfde moment."] };
  }
  const age = daysApart(today, latest.date);
  const analysis = [`Laatste meting: ${nl(latest.value)} kg${age >= 1 ? `, ${age} ${age === 1 ? "dag" : "dagen"} geleden` : ", vandaag"}.`];
  const four = buildWeightPeriods(points, today, 4);
  const twelve = buildWeightPeriods(points, today, 12);
  const picked = four.deltaKg != null ? four : twelve.deltaKg != null ? twelve : null;

  const last7 = points.filter((point): point is { date: string; value: number } => point.value != null && point.date.slice(0, 10) > addDays(today, -7)).map((point) => point.value);
  const swingKg = last7.length >= MIN_PERIOD_SAMPLES ? Math.max(...last7) - Math.min(...last7) : null;

  if (!picked || picked.recent == null || picked.previous == null || picked.deltaKg == null) {
    analysis.push(four.recent == null ? `Er zijn minder dan ${MIN_PERIOD_SAMPLES} metingen in de laatste 4 weken, dus er is nog geen trend te geven.` : `Gemiddeld ${nl(four.recent.average)} kg over de laatste 4 weken. Voor een vergelijking met de periode ervoor ontbreken metingen.`);
    return { title: "Gewicht", verdict: "Nog geen trend", tone: "neutral", analysis, tips: ["Weeg 3 tot 4 keer per week op hetzelfde moment, bijvoorbeeld 's ochtends na het toilet. Dan zie je na een paar weken een betrouwbare lijn."] };
  }

  const perWeek = picked.deltaKg / (picked.weeks * 1.5);
  analysis.push(`Gemiddeld ${nl(picked.recent.average)} kg in de laatste ${picked.weeks} weken, tegenover ${nl(picked.previous.average)} kg in de periode ervoor (${picked.deltaKg >= 0 ? "+" : "−"}${nl(Math.abs(picked.deltaKg))} kg).`);
  if (picked.direction !== "stable") analysis.push(`Dat is ${picked.deltaKg < 0 ? "−" : "+"}${nl(Math.abs(perWeek), 2)} kg per week.`);
  if (swingKg != null) analysis.push(`Binnen de laatste 7 dagen liep je gewicht ${nl(swingKg)} kg uiteen.`);
  if (weeklyKm != null && weeklyKm > 0) analysis.push(`Je liep gemiddeld ${nl(weeklyKm, 0)} km per week.`);

  let tone: AdviceTone = "good";
  let verdict = "Je gewicht is stabiel";
  if (picked.direction === "lower") {
    verdict = perWeek < -0.5 ? "Je valt snel af" : "Je gewicht daalt rustig";
    tone = perWeek < -0.5 ? "warning" : "good";
  } else if (picked.direction === "higher") {
    verdict = perWeek > 0.4 ? "Je gewicht loopt snel op" : "Je gewicht loopt langzaam op";
    tone = perWeek > 0.4 ? "warning" : "neutral";
  }

  const tips: string[] = [];
  if (picked.direction === "lower" && (perWeek < -0.5 || (recoveryWarning && perWeek < -0.3)) && weeklyKm != null && weeklyKm >= 20) tips.push("Je valt af terwijl je veel loopt. Eet voldoende koolhydraten rond je runs; te weinig brandstof drukt je herstel en maakt blessures waarschijnlijker. Houd het onder 0,5 kg per week.");
  else if (picked.direction === "lower") tips.push("Prima tempo. Blijf onder ongeveer 0,5 kg per week, dan behoud je kracht en energie voor je trainingen.");
  else if (picked.direction === "higher" && weeklyKm != null && weeklyKm >= 25) tips.push("Je loopt flink en je gewicht gaat omhoog. Dat kan spieropbouw of meer eten zijn. Beoordeel het aan je tailleomvang en hoe je loopt, niet alleen aan de weegschaal.");
  else if (picked.direction === "higher") tips.push("Wil je dit tegenhouden, kijk dan eerst naar de dagen zonder run. Iets minder eten op rustdagen werkt beter dan extra kilometers.");
  else tips.push("Je gewicht beweegt niet. Dat is een prima uitgangspunt om je trainingsopbouw op te laten werken.");
  if (swingKg != null && swingKg >= 1.5) tips.push("Schommelingen van 1 tot 2 kg binnen een week zijn vocht en eten. Weeg op hetzelfde moment en kijk naar het weekgemiddelde.");
  else tips.push("Vuistregel: 1 kg lichter is grofweg 2 seconden per km sneller, mits je sterk blijft en goed herstelt.");
  if (age >= 14) tips.unshift(`Je laatste meting is ${age} dagen oud. Weeg weer om de trend actueel te houden.`);
  return { title: "Gewicht", verdict, tone, analysis, tips: tips.slice(0, 3) };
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
    return { title: "Je runs", verdict: "Nog te weinig runs voor een oordeel", tone: "neutral", analysis: [`${last28.length} ${last28.length === 1 ? "run" : "runs"} in de laatste 4 weken. Vanaf drie runs gaat de coach patronen zoeken.`], tips: ["Bouw eerst een ritme van twee tot drie rustige runs per week. Tempo komt daarna."] };
  }
  const perWeek = km4 / 4;
  const analysis = [`${last28.length} runs in 4 weken, gemiddeld ${nl(perWeek, 0)} km per week.`];
  const growth = runsPrev >= 3 && kmPrev > 0 ? Math.round(((km4 - kmPrev) / kmPrev) * 100) : null;
  if (growth != null) analysis.push(`Dat is ${Math.abs(growth)}% ${growth >= 0 ? "meer" : "minder"} dan de 4 weken ervoor.`);
  const minutes = (kinds: string[]) => last28.filter((run) => kinds.includes(run.kind)).reduce((sum, run) => sum + run.minutes, 0);
  const totalMin = last28.reduce((sum, run) => sum + run.minutes, 0);
  const hardMin = minutes(["interval", "race"]);
  const hardShare = totalMin > 0 ? hardMin / totalMin : 0;
  const hardRuns = last28.filter((run) => run.kind === "interval" || run.kind === "race").length;
  if (totalMin > 0) analysis.push(`${Math.round((1 - hardShare) * 100)}% van je looptijd was rustig of lang, ${Math.round(hardShare * 100)}% snel.`);
  const longest = Math.max(...last28.map((run) => run.km));
  analysis.push(`Je langste run was ${nl(longest)} km.`);
  if (fitness.tone !== "unknown") analysis.push(`${fitness.label}. ${fitness.detail}`);

  let tone: AdviceTone = fitness.tone === "good" ? "good" : fitness.tone === "warning" ? "warning" : "neutral";
  let verdict = fitness.tone === "good" ? "Je loopt goed" : fitness.tone === "warning" ? "Let op je opbouw" : "Je ritme is stabiel";
  if (growth != null && growth > 30) { tone = "warning"; verdict = "Je bouwt snel op"; }
  else if (hardShare > 0.35) { tone = "warning"; verdict = "Je loopt te vaak hard"; }

  const tips: string[] = [];
  if (growth != null && growth > 15) tips.push(`Je volume steeg ${growth}%. Houd de stijging rond 10% per week en neem na drie opbouwweken een rustweek.`);
  if (hardShare > 0.3) tips.push("Je loopt meer dan 30% van je tijd snel. Maak de rustige runs echt rustig, dan houd je kracht over voor de dagen die ertoe doen.");
  if (hardRuns === 0 && last28.length >= 8) tips.push("Je hebt 4 weken geen tempo of interval gelopen. Eén keer per week 20 tot 30 minuten op tempo houdt je snelheid op peil.");
  if (perWeek > 0 && longest / (perWeek || 1) > 0.5) tips.push(`Je langste run is ${Math.round((longest / perWeek) * 100)}% van je weekvolume. Verdeel liever over een extra rustige run.`);
  if (last28.length / 4 < 2.5) tips.push("Een derde run per week levert meer op dan je lange run nog langer maken.");
  if (!tips.length) tips.push("Je opbouw klopt. Houd dit ritme vast en zoek de winst in de rustige runs.");
  return { title: "Je runs", verdict, tone, analysis, tips: tips.slice(0, 3) };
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
