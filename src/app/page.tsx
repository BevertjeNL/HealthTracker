import Link from "next/link";
import type { Metadata } from "next";
import { desc, gte, sql } from "drizzle-orm";
import { AdviceGlance } from "@/components/AdviceCard";
import { BodyAlert } from "@/components/BodyAlert";
import { CoachNav } from "@/components/CoachNav";
import { DataRefreshButton } from "@/components/DataRefreshButton";
import { RunDetailLoader } from "@/components/RunDetailLoader";
import { RunTypeChoice } from "@/components/RunTypeChoice";
import { RunLessonCard } from "@/components/RunLessonCard";
import { WeekStrip } from "@/components/WeekStrip";
import { db } from "@/db";
import { activities, healthMetrics, trainingGoals } from "@/db/schema";
import { buildAdviceSet } from "@/lib/advice";
import { buildCoachToday, buildPostRunCoach, postRunPlanWarning } from "@/lib/coach";
import { buildNextRun } from "@/lib/next-run";
import { fmtDate, fmtDuration, fmtKm, fmtPace } from "@/lib/format";
import { buildGoalPlan, dateText, raceTimeS, goalDate, upcomingRaces } from "@/lib/goal-plan";
import { clockText } from "@/lib/goal-time";
import { buildCalendarMonth, currentWeek, toCalendarRuns } from "@/lib/race-calendar";
import { KIND_LABEL, toAnalysisRun } from "@/lib/run-analysis";
import { structureSummary } from "@/lib/run-structure";
import { amsterdamDay, buildTrainingHealth } from "@/lib/training-health";
import { watchWorkout } from "@/lib/watch-workout";
import { requirePageSession } from "@/lib/page-auth";

export const metadata: Metadata = { title: "Vandaag | Pulse" };
export const dynamic = "force-dynamic";

export default async function Home() {
  await requirePageSession();
  const [runs, health, savedGoals] = await Promise.all([
    db.select().from(activities).where(gte(activities.startDate, sql<Date>`CURRENT_TIMESTAMP - INTERVAL '400 days'`)).orderBy(desc(activities.startDate)),
    db.select().from(healthMetrics).where(gte(healthMetrics.date, sql<string>`CURRENT_DATE - 400`)),
    db.select().from(trainingGoals).orderBy(trainingGoals.raceDate),
  ]);
  const now = new Date();
  const coach = buildCoachToday(runs, health, now);
  const body = buildTrainingHealth(runs, health, now);
  const last = coach.lastRun;
  const review = last ? buildPostRunCoach(last, runs, health) : null;
  const races = upcomingRaces(savedGoals, goalDate(now));
  const goal = races[0] ?? null;
  const goalPlan = goal ? buildGoalPlan(goal, runs, { recoveryScore: coach.recovery.score, loadChangePct: coach.load.changePct, sleepConcern: coach.sleep.concern, generalAdvice: coach.advice, lastRunWarning: last && review ? postRunPlanWarning(review, last.startDate) : null }, now) : null;
  const activePlan = goalPlan && goalPlan.phase === "voorbereiding" ? goalPlan : null;
  const nextRun = buildNextRun({ runs, coach, body: { alertLevel: body.alert.level, alertSignals: body.alert.signals, hrvDeltaPct: body.trends.hrvMs.deltaPct, rhrDeltaPct: body.trends.restingHeartRate.deltaPct }, planDays: activePlan?.weeks.flatMap((week) => week.days) ?? null });
  const watchSteps = watchWorkout(nextRun.detail);
  const stale = coach.healthAgeDays == null || coach.healthAgeDays > 1;

  const latestAnalysis = last ? toAnalysisRun(last) : null;
  const advice = buildAdviceSet(body, health.filter((row) => row.weightKg != null).map((row) => ({ date: row.date, value: row.weightKg })), last ? amsterdamDay(last.startDate) : null);
  const week = currentWeek(buildCalendarMonth(body.today.slice(0, 7), body.today, { planDays: activePlan?.weeks.flatMap((w) => w.days) ?? [], races: races, runs: toCalendarRuns(runs) }), body.today);

  return <div className="c-shell"><main id="main-content" className="c-container"><CoachNav active="today" />
    <header className="p-head">
      <div><span className="p-overline">VANDAAG · {fmtDate(coach.today).toUpperCase()}</span><h1>Je volgende run</h1></div>
      <DataRefreshButton healthNeedsSync={stale} lastHealthDate={coach.latestHealthDate} />
    </header>

    {!runs.length ? <section className="c-empty"><span className="c-overline">BEGIN HIER</span><h2>Je coach leert van jouw runs.</h2><p>Verbind Strava om je loopgeschiedenis te laden. Apple Health voegt herstelcontext toe zodra je iPhone de metingen verstuurt.</p><a href="/api/strava/auth" className="c-button">Verbind Strava <span>↗</span></a></section> : <>
      <section className="p-lead" aria-label="Advies voor vandaag">
        <article className={`p-decision p-decision-${nextRun.tone}`}>
          <div className="p-decision-top"><span><i className="p-dot" /> VOLGENDE RUN</span>{(nextRun.source === "schema" || coach.recovery.confidence === "onvoldoende") && <small>{nextRun.source === "schema" ? "Uit je wedstrijdschema" : coach.recovery.confidence === "onvoldoende" ? "Weinig herstelcijfers" : ""}</small>}</div>
          <span className="p-decision-kicker">{nextRun.offset === 0 ? "Vandaag" : `${nextRun.whenLabel} · ${nextRun.inLabel}`}</span>
          <h2>{nextRun.title}</h2>
          <p className="p-decision-do">{nextRun.detail}</p>
          {nextRun.basis.length > 0 && <ul className="p-decision-basis" aria-label="Waarop dit advies steunt">{nextRun.basis.map((item) => <li key={item}>{item}</li>)}</ul>}
          {watchSteps && <details className="p-watch"><summary>Zet dit op je Apple Watch</summary><ol>{watchSteps.map((step) => <li key={step}>{step}</li>)}</ol></details>}
        </article>
      </section>

      {body.alert.level !== "ok" && <BodyAlert alert={body.alert} healthAgeDays={body.healthAgeDays} />}

      {week && <section className="p-section" aria-labelledby="week-heading">
        <div className="p-section-head"><div><span className="p-overline">DEZE WEEK</span><h2 id="week-heading">Jouw week</h2></div><Link href="/goal">Hele kalender →</Link></div>
        <WeekStrip week={week} highlight={nextRun.date} />
      </section>}

      <section className="p-section" aria-labelledby="glance-heading">
        <div className="p-section-head"><div><span className="p-overline">HOE STA JE ERVOOR</span><h2 id="glance-heading">Herstel, gewicht en je runs</h2></div></div>
        <div className="p-glances">
          <AdviceGlance card={advice.recovery} href="/lichaam#herstel" />
          <AdviceGlance card={advice.weight} href="/lichaam#gewicht" />
          <AdviceGlance card={advice.runs} href="/runs#analyse" />
        </div>
      </section>

      {goalPlan && goal && <section className="p-goalbar" aria-label="Eerstvolgende wedstrijd">
        <div><span className="p-overline">EERSTVOLGENDE WEDSTRIJD</span><h2><b className="p-goal-count">{goalPlan.daysUntilRace}</b> {goalPlan.daysUntilRace === 1 ? "dag" : "dagen"} tot {goal.name ?? goalPlan.distanceLabel.toLowerCase()}</h2><p>{dateText(goal.raceDate)} · {goalPlan.phase === "aanloop" ? `gerichte voorbereiding vanaf ${dateText(goalPlan.preparationStart)}` : `doeltijd ${clockText(raceTimeS(goal))}`}</p></div>
        <Link href="/goal">Naar je kalender →</Link>
      </section>}
      {!goalPlan && <section className="p-goalbar" aria-label="Wedstrijddoel"><div><span className="p-overline">JE WEDSTRIJD</span><h2>Kies je volgende wedstrijd</h2><p>Zet een datum op de kalender en je krijgt een schema vanuit je huidige basis.</p></div><Link href="/goal">Open de kalender →</Link></section>}

      {last && review && <section className="p-section" aria-labelledby="last-run-title">
        <div className="p-section-head"><div><span className="p-overline">NA JE LAATSTE RUN</span><h2 id="last-run-title">{last.name || "Hardlooptraining"}</h2></div><Link href={`/runs/${last.id}`}>Volledige analyse →</Link></div>
        {latestAnalysis && latestAnalysis.raw._coach_detail_loaded !== true && !Array.isArray(latestAnalysis.raw.splits_metric) && <RunDetailLoader activityId={last.id} />}
        <div className="p-runhead"><span className="c-kind">{KIND_LABEL[review.kind]}</span><span>{fmtDate(last.startDate)}</span><b>{fmtKm(last.distanceM)}</b><b>{fmtPace(last.avgPaceMinPerKm)}</b><b>{fmtDuration(last.movingTimeS)}</b></div>
        {review.pacing?.needsConfirmation && review.pacing.structure && <RunTypeChoice runId={last.id} kind={review.kind} sourceLabel="" override={last.kindOverride} ask={{ summary: structureSummary(review.pacing.structure), steadyKind: review.kind === "long" ? "long" : "easy" }} askOnly />}
        <RunLessonCard lesson={review.lesson} compact />
      </section>}
    </>}
    <footer className="c-footer">PULSE / JOUW HARDLOOPCOACH <span>Strava × Apple Health</span></footer>
  </main></div>;
}
