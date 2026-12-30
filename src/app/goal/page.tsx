import type { Metadata } from "next";
import { desc, gte, sql } from "drizzle-orm";
import Link from "next/link";
import { CoachNav } from "@/components/CoachNav";
import { RaceCalendar, TONE_NAME } from "@/components/RaceCalendar";
import { GoalEditor } from "@/components/GoalEditor";
import { TargetAdvice } from "@/components/TargetAdvice";
import { deleteTrainingGoalAction } from "@/app/goal/actions";
import { db } from "@/db";
import { activities, healthMetrics, trainingGoals } from "@/db/schema";
import { buildCoachToday, buildPostRunCoach, postRunPlanWarning } from "@/lib/coach";
import { addDays, buildGoalPlan, dateText, daysBetween, distanceName, GOAL_DISTANCES, goalDate, paceText, raceTimeS, raceTitle, upcomingRaces, type SavedRace } from "@/lib/goal-plan";
import { buildTargetProfile, clockText, judgeTargetTime } from "@/lib/goal-time";
import { buildCalendarMonth, isDay, isMonth, shiftMonth, toCalendarRuns } from "@/lib/race-calendar";
import { toAnalysisRun } from "@/lib/run-analysis";
import { requirePageSession } from "@/lib/page-auth";

export const metadata: Metadata = { title: "Kalender | Pulse" };
export const dynamic = "force-dynamic";

type Query = { maand?: string; dag?: string; nieuw?: string; wijzig?: string };

export default async function GoalPage({ searchParams }: { searchParams: Promise<Query> }) {
  await requirePageSession();
  const query = await searchParams;
  const now = new Date();
  const today = goalDate(now);
  const [runs, health, saved] = await Promise.all([
    db.select().from(activities).where(gte(activities.startDate, sql<Date>`CURRENT_TIMESTAMP - INTERVAL '400 days'`)).orderBy(desc(activities.startDate)),
    db.select().from(healthMetrics).where(gte(healthMetrics.date, sql<string>`CURRENT_DATE - 400`)),
    db.select().from(trainingGoals).orderBy(trainingGoals.raceDate),
  ]);
  const upcoming = upcomingRaces(saved, today);
  const goal = upcoming[0] ?? null;
  const past = saved.filter((race) => race.raceDate < today);
  const coach = buildCoachToday(runs, health, now);
  const review = coach.lastRun ? buildPostRunCoach(coach.lastRun, runs, health) : null;
  const plan = goal ? buildGoalPlan(goal, runs, { recoveryScore: coach.recovery.score, loadChangePct: coach.load.changePct, generalAdvice: coach.advice, lastRunWarning: coach.lastRun && review ? postRunPlanWarning(review, coach.lastRun.startDate) : null }, now) : null;
  const planDays = plan && plan.phase === "voorbereiding" ? plan.weeks.flatMap((week) => week.days) : [];
  const analysisRuns = runs.map(toAnalysisRun);
  // The schedule grouped by weeks before the race; rest days are left out.
  const schemaWeeks: Array<{ weeksOut: number; days: typeof planDays }> = [];
  if (goal) for (const day of [...planDays, ...(plan && plan.daysUntilRace <= 28 && !planDays.some((item) => item.date === plan.raceDay.date) ? [plan.raceDay] : [])]) {
    if (day.tone === "rest") continue;
    const weeksOut = Math.max(1, Math.ceil(daysBetween(goal.raceDate, day.date) / 7));
    const week = schemaWeeks.find((item) => item.weeksOut === weeksOut);
    if (week) week.days.push(day); else schemaWeeks.push({ weeksOut, days: [day] });
  }
  const profiles = GOAL_DISTANCES.map((item) => buildTargetProfile(analysisRuns, item.meters, now));

  const selected = isDay(query.dag) ? query.dag : null;
  const start = isMonth(query.maand) ? query.maand : selected && (selected.slice(0, 7) < today.slice(0, 7) || selected.slice(0, 7) > shiftMonth(today.slice(0, 7), 2)) ? selected.slice(0, 7) : today.slice(0, 7);
  const calendarRuns = toCalendarRuns(runs);
  // A year back and a year ahead, plus the requested month when it lies outside that.
  const thisMonth = today.slice(0, 7);
  const from = [shiftMonth(thisMonth, -12), start].sort()[0];
  const until = [shiftMonth(thisMonth, 13), shiftMonth(start, 2)].sort()[1];
  const monthKeys: string[] = [];
  for (let month = from; month <= until && monthKeys.length < 48; month = shiftMonth(month, 1)) monthKeys.push(month);
  const months = monthKeys.map((month) => buildCalendarMonth(month, today, { planDays, races: saved, runs: calendarRuns }));
  const selectedDay = selected ? buildCalendarMonth(selected.slice(0, 7), today, { planDays, races: saved, runs: calendarRuns }).weeks.flatMap((week) => week.days).find((day) => day.date === selected) ?? null : null;
  const canAddOn = (date: string) => daysBetween(date, today) >= 1 && daysBetween(date, today) <= 365 && !saved.some((race) => race.raceDate === date);
  const addDate = selected && canAddOn(selected) ? selected : "";
  const editorRange = { today, minDate: addDays(today, 1), maxDate: addDays(today, 365), profiles };

  const judgment = (race: SavedRace) => {
    const profile = profiles.find((item) => item.distanceM === race.distanceM);
    return profile ? judgeTargetTime(profile, raceTimeS(race), daysBetween(race.raceDate, today) / 7) : null;
  };

  return <div className="c-shell"><main id="main-content" className="c-container"><CoachNav active="goal" />
    <header className="p-head"><div><span className="p-overline">JE HARDLOOPKALENDER</span><h1>Kalender</h1></div></header>
    <details className="k-add" id="nieuw" key={`add-${addDate}-${query.nieuw ?? ""}`} open={query.nieuw != null || !saved.length}>
      <summary>+ Wedstrijd toevoegen</summary>
      <div className="k-add-body"><GoalEditor goal={null} defaultDate={addDate} {...editorRange} /></div>
    </details>
    <section className="p-section" aria-label="Kalender"><RaceCalendar months={months} start={start} current={thisMonth} selected={selected} /></section>
    {selectedDay && selected && <section className="k-panel" id="dag" aria-label="Geselecteerde dag">
      <div className="k-panel-head"><div><span className="p-overline">{selected === today ? "VANDAAG" : selected < today ? "EERDER" : "GEPLAND"}</span><h2>{dateText(selected)}</h2></div></div>
      {selectedDay.entries.length === 0 && <p className="k-panel-empty">{selected < today ? "Op deze dag is niet gelopen." : plan?.phase === "voorbereiding" && daysBetween(selected, today) <= 28 ? "Rustdag in je schema." : "Nog niets gepland."}</p>}
      <ul className="k-panel-list">{selectedDay.entries.map((entry, index) => <li key={`${entry.kind}-${index}`} className={`k-panel-item k-panel-${entry.kind === "plan" ? entry.tone : entry.kind}`}>
        {entry.kind === "done" && <><b>Gelopen · {entry.km.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km</b><span>{entry.title}</span><Link href={`/runs/${entry.id}`}>Bekijk de analyse →</Link></>}
        {entry.kind === "plan" && <><b>{TONE_NAME[entry.tone] ?? entry.title} · {entry.title}</b><span>{entry.detail}</span></>}
        {entry.kind === "race" && <><b>{entry.name ?? distanceName(entry.distanceM)}</b><span>{entry.name ? `${distanceName(entry.distanceM)} · ` : ""}Doeltijd {clockText(raceTimeS(entry))}</span>{selected >= today && <Link href={`/goal?wijzig=${entry.id}#race-${entry.id}`}>Wijzig →</Link>}</>}
      </li>)}</ul>
      {addDate && <Link className="k-panel-cta" href={`/goal?maand=${start}&dag=${addDate}&nieuw=1#nieuw`}>+ Wedstrijd op deze dag</Link>}
    </section>}
    {upcoming.length > 0 && <section className="p-section" aria-labelledby="races-title">
      <div className="p-section-head"><div><span className="p-overline">JE WEDSTRIJDEN</span><h2 id="races-title">{upcoming.length} {upcoming.length === 1 ? "wedstrijd" : "wedstrijden"}</h2></div></div>
      <ol className="k-races">{upcoming.map((race) => { const verdict = judgment(race); const days = daysBetween(race.raceDate, today); return <li key={race.id} id={`race-${race.id}`}>
        <div className="k-race-days"><b>{days}</b><span>{days === 1 ? "dag" : "dagen"}</span></div>
        <div className="k-race-info"><h3><i aria-hidden="true">⚑</i>{raceTitle(race)}</h3><p>{dateText(race.raceDate)}{race.name ? ` · ${distanceName(race.distanceM)}` : ""}</p><p>Doeltijd <b>{clockText(raceTimeS(race))}</b> · {paceText(race.targetPaceSecPerKm)}/km</p>{verdict && <TargetAdvice judgment={verdict} />}</div>
        <details className="k-edit" open={query.wijzig === String(race.id)}><summary>Wijzig</summary><div className="k-edit-body"><GoalEditor key={`${race.id}-${race.raceDate}-${race.targetTimeS}`} goal={race} defaultDate={race.raceDate} {...editorRange} /><form action={deleteTrainingGoalAction}><input type="hidden" name="id" value={race.id} /><button type="submit" className="k-delete">Verwijder wedstrijd</button></form></div></details>
      </li>; })}</ol>
    </section>}
    {past.length > 0 && <details className="k-past"><summary>Eerdere wedstrijden ({past.length})</summary><ul>{past.map((race) => <li key={race.id}><span>{dateText(race.raceDate)} · {raceTitle(race)}</span><form action={deleteTrainingGoalAction}><input type="hidden" name="id" value={race.id} /><button type="submit" className="k-delete">Verwijder</button></form></li>)}</ul></details>}
    {plan && (plan.phase === "aanloop" ? <p className="k-note">Je gerichte voorbereiding begint {dateText(plan.preparationStart)}. Tot dan loop je je normale ritme.</p> : <>
      <section className="g-assessment"><div><span className="c-overline">WAT JE BASIS NU TOELAAT</span><h2>{plan.level}</h2><p>{plan.assessment}</p></div><ul>{plan.evidence.map((item) => <li key={item}>{item}</li>)}</ul></section>
      <section className="p-section" aria-labelledby="schema-title">
        <div className="p-section-head"><div><span className="p-overline">TRAININGSSCHEMA</span><h2 id="schema-title">Wat je wanneer loopt</h2></div></div>
        <dl className="k-paces">
          <div className="rest"><dt>Rustig</dt><dd>{paceText(plan.paces.easyFast)}–{paceText(plan.paces.easySlow)}</dd></div>
          <div className="race"><dt>Wedstrijdtempo</dt><dd>{paceText(plan.paces.race)}</dd></div>
          <div className="threshold"><dt>Drempel</dt><dd>{paceText(plan.paces.threshold)}</dd></div>
          <div className="interval"><dt>Interval</dt><dd>{paceText(plan.paces.interval)}</dd></div>
        </dl>
        {schemaWeeks.map((week) => <div className="k-week" key={week.weeksOut}>
          <h3>{week.weeksOut <= 1 ? "Wedstrijdweek" : `${week.weeksOut} weken voor de start`}</h3>
          <ol>{week.days.map((day) => <li key={day.date} className={day.tone}><div><b>{dateText(day.date)}</b><strong>{day.title}</strong></div><p>{day.detail}</p></li>)}</ol>
        </div>)}
        <p className="k-note">Tempo&apos;s per km. Gemiste training? Sla hem over, niet inhalen.</p>
      </section>
    </>)}
    <footer className="c-footer">PULSE / JOUW HARDLOOPCOACH <span>Strava × Apple Health</span></footer>
  </main></div>;
}
