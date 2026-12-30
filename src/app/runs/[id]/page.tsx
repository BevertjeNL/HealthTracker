import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { CoachNav } from "@/components/CoachNav";
import { RunLessonCard } from "@/components/RunLessonCard";
import { RaceMarker } from "@/components/RaceMarker";
import { structureSummary } from "@/lib/run-structure";
import { RunTypeChoice } from "@/components/RunTypeChoice";
import { RunCoach } from "@/components/RunCoach";
import { RunDetailLoader } from "@/components/RunDetailLoader";
import { SplitAnalyzer, type RunSplit } from "@/components/SplitAnalyzer";
import { db } from "@/db";
import { activities, healthMetrics, trainingGoals } from "@/db/schema";
import { daysBetween, goalDate, upcomingRaces } from "@/lib/goal-plan";
import { RunVerdictPanel } from "@/components/RunVerdictPanel";
import { buildRunVerdicts } from "@/lib/run-verdicts";
import { buildActivePlan } from "@/lib/active-plan";
import { buildPostRunCoach } from "@/lib/coach";
import { buildGoalFeedback } from "@/lib/goal-feedback";
import { paceText, raceTitle } from "@/lib/goal-plan";
import { KmBars } from "@/components/KmBars";
import { RunHero } from "@/components/RunHero";
import { buildHrZones, buildKmBars, buildRunBadges, targetLinePct } from "@/lib/run-visual";
import { estimateHalfMarathonTime } from "@/lib/half-time";
import { analyzePacing, KIND_LABEL, KIND_SOURCE_LABEL, kindSource, lapsAreDistinct, parseKmSplits, parseLaps, raceStatus, RACE_STATUS_LABEL, runIntent, toAnalysisRun } from "@/lib/run-analysis";
import { buildRunStory } from "@/lib/run-story";
import { RunBodyCard } from "@/components/RunBodyCard";
import { buildRunBodyContext, buildRunLoads } from "@/lib/training-health";
import { requirePageSession } from "@/lib/page-auth";
import { parseActivityId } from "@/lib/activity-id";

export const metadata: Metadata = { title: "Runanalyse | Pulse" };
export const dynamic = "force-dynamic";

export default async function RunDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageSession();
  const { id } = await params;
  const parsedId = parseActivityId(id);
  if (parsedId === null) notFound();
  const [run] = await db.select().from(activities).where(eq(activities.id, parsedId)).limit(1);
  if (!run) notFound();
  const allRuns = await db.select().from(activities);
  const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(run.startDate);
  const health = await db.select().from(healthMetrics);
  const savedGoals = await db.select().from(trainingGoals).orderBy(trainingGoals.raceDate);
  const nextRace = upcomingRaces(savedGoals, goalDate(new Date()))[0] ?? null;
  const weeksToRace = nextRace && nextRace.distanceM >= 20600 && nextRace.distanceM <= 22200 ? Math.max(0, Math.round(daysBetween(nextRace.raceDate, goalDate(new Date())) / 7)) : null;
  const coach = buildPostRunCoach(run, allRuns, health, weeksToRace);
  const active = buildActivePlan(savedGoals, allRuns, health);
  const goalFeedback = active.goal ? buildGoalFeedback(run, active.goal, active.planDays) : null;
  const loads = buildRunLoads(allRuns, health);
  const runLoad = loads.find((item) => item.id === run.id);
  const bodyContext = buildRunBodyContext(runLoad, localDate, health, loads);
  const analysisRun = toAnalysisRun(run);
  const status = raceStatus(analysisRun);
  const half = estimateHalfMarathonTime(analysisRun);
  const maxHr = allRuns.reduce((max, item) => Math.max(max, item.maxHeartRate ?? 0), 0) || null;
  const kmUnits = parseKmSplits(analysisRun.raw);
  const lapUnits = parseLaps(analysisRun.raw);
  const kmAnalysis = analyzePacing(kmUnits, coach.kind, { maxHrObserved: maxHr, unitName: "kilometer", intent: runIntent(analysisRun), structureUnits: lapsAreDistinct(lapUnits, kmUnits) ? lapUnits : undefined });
  const lapAnalysis = lapsAreDistinct(lapUnits, kmUnits) ? analyzePacing(lapUnits, coach.kind, { maxHrObserved: maxHr, unitName: "ronde", intent: runIntent(analysisRun) }) : null;
  const askInfo = coach.pacing?.needsConfirmation && coach.pacing.structure ? { summary: structureSummary(coach.pacing.structure), steadyKind: coach.kind === "long" ? ("long" as const) : ("easy" as const) } : null;
  const story = buildRunStory(analysisRun, coach.kind, kmAnalysis, kmUnits, lapUnits);
  const targetPace = active.goal?.targetPaceSecPerKm ?? null;
  const bars = buildKmBars(kmUnits, targetPace);
  const target = active.goal && targetPace != null && bars.length ? { pct: targetLinePct(kmUnits, targetPace), paceSec: targetPace, pace: paceText(targetPace), name: raceTitle(active.goal), judge: coach.kind === "race" || coach.kind === "interval" } : null;
  const since = run.startDate.getTime() - 42 * 86_400_000;
  const recentLoads = loads.filter((item) => { const other = allRuns.find((row) => row.id === item.id); return item.id !== run.id && other != null && other.startDate.getTime() >= since && other.startDate < run.startDate; }).map((item) => item.load);
  const verdicts = buildRunVerdicts({ kind: coach.kind, distanceM: run.distanceM ?? 0, movingTimeS: run.movingTimeS ?? 0, hr: run.avgHeartRate, maxHr, load: runLoad?.load ?? null, recentLoads, units: kmUnits, pacing: kmAnalysis, half, goal: active.goal });
  // Start, midden en slot staan al in de les en in de analyse per kilometer; hier alleen wat daar niet staat.
  const extraPoints = story.points.filter((point) => !["Start", "Midden", "Slot"].includes(point.phase));
  const raw = analysisRun.raw;
  const splits: RunSplit[] = Array.isArray(raw.splits_metric) ? raw.splits_metric.flatMap((value) => {
    if (!value || typeof value !== "object") return [];
    const split = value as Record<string, unknown>;
    if (typeof split.split !== "number" || typeof split.distance !== "number" || typeof split.moving_time !== "number" || typeof split.average_speed !== "number") return [];
    return [{ split: split.split, distance: split.distance, movingTime: split.moving_time, elevationDifference: typeof split.elevation_difference === "number" ? split.elevation_difference : 0, averageSpeed: split.average_speed, averageHeartRate: typeof split.average_heartrate === "number" ? split.average_heartrate : null }];
  }) : [];
  const stravaId = /^\d+$/.test(run.stravaId) ? run.stravaId : null;

  return <div className="c-shell"><main id="main-content" className="c-container"><CoachNav active="runs" />
    <p className="p-back"><Link href="/runs" className="p-headlink">← Alle runs</Link></p>
    <RunHero theme={status === "confirmed" ? "race" : status === "probable" ? "maybe" : coach.kind} label={status === "none" ? KIND_LABEL[coach.kind] : RACE_STATUS_LABEL[status]} name={run.name || "Hardlooptraining"} date={run.startDate} distanceM={run.distanceM ?? 0} movingTimeS={run.movingTimeS ?? 0} paceMinPerKm={run.avgPaceMinPerKm} hr={run.avgHeartRate} load={runLoad?.load ?? null} half={half} badges={buildRunBadges(run, allRuns, bars)} />
    {verdicts && <RunVerdictPanel verdicts={verdicts} next={goalFeedback?.next ?? null} />}
    <KmBars bars={bars} zones={buildHrZones(kmUnits, maxHr)} target={target} />
    {raw._coach_detail_loaded !== true && !Array.isArray(raw.splits_metric) && <RunDetailLoader activityId={run.id} />}
    <section className="c-detail-lesson">{askInfo && <RunTypeChoice runId={run.id} kind={coach.kind} sourceLabel="" override={run.kindOverride} ask={askInfo} askOnly />}</section>
    <details className="p-fold">
      <summary><span>Per kilometer en meer details</span><small>voor als je dieper wilt</small></summary>
    <section className="c-detail-lesson"><RunLessonCard lesson={coach.lesson} /></section>
    <section className="p-section" aria-label="Lichaam rond deze run"><RunBodyCard context={bodyContext} loadBasis={runLoad?.loadBasis} /></section>
    {(extraPoints.length > 0 || story.available.length > 0) && <section className="c-run-story" aria-label="Wat Strava verder laat zien"><div className="c-section-heading"><div><span className="c-overline">INSPANNING</span><h2>Wat Strava verder laat zien.</h2></div></div>{extraPoints.length > 0 && <div className="c-story-grid">{extraPoints.map((point) => <article className={`c-story-point ${point.tone}`} key={point.phase}><span className={`c-mini-judgment ${point.tone}`}>{point.phase.toUpperCase()}</span><h3>{point.title}</h3><p>{point.detail}</p></article>)}</div>}<p className="c-data-coverage"><strong>Beschikbaar:</strong> {story.available.join(" · ")}.</p></section>}
    <section className="c-detail-more"><div className="c-section-heading"><div><span className="c-overline">DIEPGANG</span><h2>Per kilometer.</h2></div></div>{status === "probable" && <p className="c-story-empty">Op de naam herkend als wedstrijd.</p>}{status === "probable" && <RaceMarker runId={run.id} isRace override={run.kindOverride} variant="suggestion" />}<RunTypeChoice runId={run.id} kind={coach.kind} sourceLabel={KIND_SOURCE_LABEL[kindSource(analysisRun)]} override={run.kindOverride} />{kmAnalysis || lapAnalysis ? <RunCoach targetPaceSec={targetPace} kind={coach.kind} km={kmAnalysis} laps={lapAnalysis} comparison={coach.comparison} /> : <p className="c-story-empty">{raw._coach_detail_loaded === true ? "Er zijn te weinig volledige splits of rondes om een betrouwbaar verloop te tekenen." : "De kilometeranalyse verschijnt zodra Strava de details heeft geleverd."}</p>}<details className="c-deep-dive"><summary>Een deel van je run analyseren <span>+</span></summary><SplitAnalyzer activityId={run.id} splits={splits} detailLoaded={raw._coach_detail_loaded === true || Array.isArray(raw.splits_metric)} /></details>{stravaId && <a className="c-strava-link" href={`https://www.strava.com/activities/${stravaId}`} target="_blank" rel="noopener noreferrer">Bekijk de originele activiteit op Strava ↗</a>}</section>
    </details>
    <footer className="c-footer">PULSE / JOUW HARDLOOPCOACH <span>Strava × Apple Health</span></footer>
  </main></div>;
}
