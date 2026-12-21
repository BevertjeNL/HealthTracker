import type { Metadata } from "next";
import { desc, gte, sql } from "drizzle-orm";
import Link from "next/link";
import { CoachNav } from "@/components/CoachNav";
import { RaceCalendar, TONE_NAME } from "@/components/RaceCalendar";
import { GoalEditor } from "@/components/GoalEditor";
import { deleteTrainingGoalAction } from "@/app/goal/actions";
import { db } from "@/db";
import { activities, healthMetrics, trainingGoals } from "@/db/schema";
import { buildCoachToday, buildPostRunCoach, postRunPlanWarning } from "@/lib/coach";
import { addDays, buildGoalPlan, dateText, daysBetween, goalDate, upcomingRaces } from "@/lib/goal-plan";
import { buildCalendarMonth, isDay, isMonth, toCalendarRuns } from "@/lib/race-calendar";
import { requirePageSession } from "@/lib/page-auth";

export const metadata: Metadata = { title: "Doel | Pulse" };
export const dynamic = "force-dynamic";

export default async function GoalPage({ searchParams }: { searchParams: Promise<{ maand?: string; dag?: string }> }) {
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
  const month = isMonth(query.maand) ? query.maand : isDay(query.dag) ? query.dag.slice(0, 7) : today.slice(0, 7);
  const calendar = buildCalendarMonth(month, today, { planDays, races: saved, runs: toCalendarRuns(runs) });
  const selected = isDay(query.dag) ? query.dag : month === today.slice(0, 7) ? today : null;
  const selectedDay = selected ? calendar.weeks.flatMap((week) => week.days).find((day) => day.date === selected) ?? null : null;
  const selectedRace = selected ? saved.find((race) => race.raceDate === selected) ?? null : null;
  const canAddRace = selected != null && daysBetween(selected, today) >= 1 && daysBetween(selected, today) <= 365 && !selectedRace;
  const raceName = (meters: number) => meters === 21097 ? "Halve marathon" : `${meters / 1000} kilometer`;
  return <div className="c-shell"><main id="main-content" className="c-container"><CoachNav active="goal" />
    <header className="p-head"><div><span className="p-overline">JE HARDLOOPKALENDER</span><h1>Plan je loopjaar</h1><p>Tik op een dag om te zien wat er staat, of zet er een wedstrijd op.</p></div></header>
    {goal && plan && <section className="g-countdown" aria-label="Aftellen naar de eerstvolgende wedstrijd"><div className="g-count-main"><span className="c-overline">EERSTVOLGENDE START</span><div className="g-count-hero"><div className="g-count-number"><strong>{plan.daysUntilRace}</strong><span>{plan.daysUntilRace === 1 ? "dag" : "dagen"}</span></div><div><h2>{plan.distanceLabel}</h2><time dateTime={goal.raceDate}>{dateText(goal.raceDate)}</time><p>{plan.phase === "aanloop" ? `Gerichte voorbereiding vanaf ${dateText(plan.preparationStart)}` : plan.daysUntilRace <= 7 ? "Raceweek. Frisheid gaat nu voor extra kilometers." : "Je voorbereiding loopt. De winst komt uit herhalen én herstellen."}</p></div></div></div><div className="g-count-queue"><span className="c-overline">DAARNA</span>{upcoming.length > 1 ? <ol>{upcoming.slice(1).map((race) => <li key={race.id}><span className="g-count-pin" aria-hidden="true" /><span><strong>{race.distanceM === 21097 ? "Halve marathon" : `${race.distanceM / 1000} kilometer`}</strong><time dateTime={race.raceDate}>{dateText(race.raceDate)}</time></span><b>{daysBetween(race.raceDate, today)} d</b></li>)}</ol> : <p>Geen andere wedstrijden gepland.</p>}</div></section>}
    <section className="p-section" aria-label="Kalender">
      <RaceCalendar data={calendar} selected={selected} />
    </section>
    {selectedDay && selected && <section className="k-panel" id="dag" aria-label="Geselecteerde dag">
      <div className="k-panel-head"><div><span className="p-overline">{selected === today ? "VANDAAG" : selected < today ? "EERDER" : "GEPLAND"}</span><h2>{dateText(selected)}</h2></div></div>
      {selectedDay.entries.length === 0 && <p className="k-panel-empty">{selected < today ? "Op deze dag is niet gelopen." : plan?.phase === "voorbereiding" && daysBetween(selected, today) <= 28 ? "Rustdag in je schema." : "Nog niets gepland."}</p>}
      <ul className="k-panel-list">{selectedDay.entries.map((entry, index) => <li key={`${entry.kind}-${index}`} className={`k-panel-item k-panel-${entry.kind === "plan" ? entry.tone : entry.kind}`}>
        {entry.kind === "done" && <><b>Gelopen · {entry.km.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km</b><span>{entry.title}</span><Link href={`/runs/${entry.id}`}>Bekijk de analyse →</Link></>}
        {entry.kind === "plan" && <><b>{TONE_NAME[entry.tone] ?? entry.title} · {entry.title}</b><span>{entry.detail}</span></>}
        {entry.kind === "race" && <><b>{raceName(entry.distanceM)}</b><span>Doeltempo {Math.floor(entry.targetPaceSecPerKm / 60)}:{String(entry.targetPaceSecPerKm % 60).padStart(2, "0")}/km</span></>}
      </li>)}</ul>
      {selectedRace && <details className="g-calendar-edit"><summary>Wijzig of verwijder deze wedstrijd</summary><div className="g-calendar-edit-inner"><GoalEditor key={selectedRace.id} goal={selectedRace} defaultDate={selectedRace.raceDate} minDate={addDays(today, 1)} maxDate={addDays(today, 365)} /><form action={deleteTrainingGoalAction}><input type="hidden" name="id" value={selectedRace.id} /><button type="submit" className="g-delete">Verwijder wedstrijd</button></form></div></details>}
      {canAddRace && <div className="k-panel-add"><h3>Wedstrijd op deze dag</h3><GoalEditor key={selected} goal={null} defaultDate={selected} minDate={addDays(today, 1)} maxDate={addDays(today, 365)} /></div>}
    </section>}
    {!saved.length && <section className="g-setup" aria-labelledby="goal-setup-title"><div className="g-setup-copy"><span className="c-overline">NOG GEEN WEDSTRIJD</span><h2 id="goal-setup-title">Kies een dag in de kalender.</h2><p>Tik op de dag van je wedstrijd en vul afstand en richttempo in. Daarna bouwt de coach je schema.</p></div></section>}
    {upcoming.length > 0 && <section className="g-calendar" aria-labelledby="g-calendar-title"><div className="c-section-heading"><div><span className="c-overline">JE WEDSTRIJDEN</span><h2 id="g-calendar-title">{upcoming.length} {upcoming.length === 1 ? "wedstrijd" : "wedstrijden"}</h2></div></div><ol>{upcoming.map((race, index) => <li key={race.id} className={index === 0 ? "is-next" : ""}><div className="g-calendar-date"><time dateTime={race.raceDate}>{dateText(race.raceDate)}</time><span>{index === 0 ? "Eerstvolgende" : `Over ${daysBetween(race.raceDate, today)} dagen`}</span></div><div className="g-calendar-info"><strong>{race.distanceM === 21097 ? "Halve marathon" : `${race.distanceM / 1000} kilometer`}</strong><span>Doeltempo {Math.floor(race.targetPaceSecPerKm / 60)}:{String(race.targetPaceSecPerKm % 60).padStart(2, "0")}/km</span></div><details className="g-calendar-edit"><summary>Wijzig</summary><div className="g-calendar-edit-inner"><GoalEditor goal={race} defaultDate={race.raceDate} minDate={addDays(today, 1)} maxDate={addDays(today, 365)} /><form action={deleteTrainingGoalAction}><input type="hidden" name="id" value={race.id} /><button type="submit" className="g-delete">Verwijder wedstrijd</button></form></div></details></li>)}</ol></section>}
    {past.length > 0 && <details className="g-past"><summary>Eerdere geplande wedstrijden ({past.length})</summary><ul>{past.map((race) => <li key={race.id}><span>{dateText(race.raceDate)} · {race.distanceM === 21097 ? "Halve marathon" : `${race.distanceM / 1000} kilometer`}</span><form action={deleteTrainingGoalAction}><input type="hidden" name="id" value={race.id} /><button type="submit">Verwijder</button></form></li>)}</ul></details>}
    {plan && <>
      {plan.phase === "aanloop" ? <section className="g-wait"><span className="c-overline">NU NOG GEEN WEDSTRIJDSCHEMA</span><h2>De echte voorbereiding begint {dateText(plan.preparationStart)}.</h2><p>Voor deze {plan.distanceLabel.toLowerCase()} is {plan.preparationWeeks} weken gericht trainen een zinnige aanloop met jouw huidige loopbasis. Tot dan: volg je normale loopritme, houd het plezierig en bouw geen kilometers of tempo op om alvast een vinkje te zetten. Je dagelijkse coach blijft je eerstvolgende passende run kiezen.</p><span>Nog {daysBetween(plan.preparationStart, today)} dagen tot de start van de voorbereiding.</span></section> : <>
        <section className="g-assessment"><div><span className="c-overline">WAT JE BASIS NU TOELAAT</span><h2>{plan.level}</h2><p>{plan.assessment}</p></div><ul>{plan.evidence.map((item) => <li key={item}>{item}</li>)}</ul></section>
        <p className="k-note">Gemiste training? Sla hem over, niet inhalen. Je Strava-runs verschijnen vanzelf in de kalender.</p>
        {plan.daysUntilRace <= 28 && <section className="g-race"><span className="c-overline">WEDSTRIJDDAG</span><div><h2>{plan.raceDay.title}</h2><p>{plan.raceDay.detail}</p></div></section>}
      </>}
    </>}
    <footer className="c-footer">PULSE / JOUW HARDLOOPCOACH <span>Strava × Apple Health</span></footer>
  </main></div>;
}
