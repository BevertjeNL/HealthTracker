import type { Metadata } from "next";
import Link from "next/link";
import { asc, desc, gte, sql } from "drizzle-orm";
import { AdviceCard } from "@/components/AdviceCard";
import { BodyAlert } from "@/components/BodyAlert";
import { CoachNav } from "@/components/CoachNav";
import { MetricExplorer, type ExplorerGroup } from "@/components/MetricExplorer";
import { WeightChartPanel } from "@/components/WeightChartPanel";
import { db } from "@/db";
import { activities, healthMetrics } from "@/db/schema";
import { buildAdviceSet } from "@/lib/advice";
import { fmtDay } from "@/lib/format";
import { amsterdamDay, buildBodyAlert, buildTrainingHealth, daysApart, healthTrend, shiftDay, trendSpec, type HealthKey, type HealthTrend } from "@/lib/training-health";
import { BODY_KEYS, FORM_KEYS } from "@/lib/training-health";
import { analyzeSleep } from "@/lib/sleep";
import { requirePageSession } from "@/lib/page-auth";

export const metadata: Metadata = { title: "Lichaam | Pulse" };
export const dynamic = "force-dynamic";

const COLORS: Partial<Record<HealthKey, string>> = { hrvMs: "var(--series-hrv)", restingHeartRate: "var(--series-rhr)", vo2Max: "var(--series-vo2)", weightKg: "var(--series-weight)", respiratoryRate: "var(--series-rhr)", oxygenSaturationPct: "var(--series-vo2)", steps: "var(--series-steps)", exerciseMinutes: "var(--series-run)", runningPowerW: "var(--series-run)", runningStrideLengthM: "var(--series-vo2)", runningGroundContactTimeMs: "var(--series-weight)", runningVerticalOscillationCm: "var(--series-steps)" };
const DIGITS: Partial<Record<HealthKey, number>> = { vo2Max: 1, weightKg: 1, respiratoryRate: 1, oxygenSaturationPct: 1, runningStrideLengthM: 2, runningVerticalOscillationCm: 1 };
const HERSTEL: HealthKey[] = ["sleepHours", "hrvMs", "restingHeartRate", "respiratoryRate", "oxygenSaturationPct"];
const CONDITIE: HealthKey[] = ["vo2Max", "steps", "exerciseMinutes"]; // gewicht heeft hieronder een eigen paneel

export default async function BodyPage() {
  await requirePageSession();
  const [rows, runs] = await Promise.all([
    db.select().from(healthMetrics).where(gte(healthMetrics.date, sql<string>`CURRENT_DATE - 800`)).orderBy(asc(healthMetrics.date)),
    db.select().from(activities).where(gte(activities.startDate, sql<Date>`CURRENT_TIMESTAMP - INTERVAL '400 days'`)).orderBy(desc(activities.startDate)),
  ]);
  const weightRows = await db.select({ date: healthMetrics.date, weightKg: healthMetrics.weightKg }).from(healthMetrics).where(sql`${healthMetrics.weightKg} is not null`).orderBy(asc(healthMetrics.date));
  const today = amsterdamDay(new Date());
  const sleep = analyzeSleep(rows, today);
  const training = buildTrainingHealth(runs, rows, new Date());
  const lastRun = runs[0] ? amsterdamDay(runs[0].startDate) : null;
  const advice = buildAdviceSet(training, weightRows.filter((row) => row.weightKg != null).map((row) => ({ date: row.date, value: row.weightKg })), lastRun);
  const trends = Object.fromEntries([...BODY_KEYS, ...FORM_KEYS].map((key) => [key, healthTrend(rows, key, today, { seriesDays: 730 })])) as Record<HealthKey, HealthTrend>;
  const alert = buildBodyAlert(BODY_KEYS.map((key) => trends[key]));
  const latest = rows.at(-1)?.date ?? null;
  const ageDays = latest ? daysApart(today, latest) : null;
  const coverage = [...BODY_KEYS, ...FORM_KEYS].map((key) => {
    const spec = trendSpec(key);
    const withValue = rows.filter((row) => row[key] != null);
    const lastDate = withValue.at(-1)?.date ?? null;
    return { key, label: spec.label, lastDate, age: lastDate ? daysApart(today, lastDate) : null, last30: withValue.filter((row) => row.date > shiftDay(today, -30)).length };
  });
  const formStale = FORM_KEYS.every((key) => trends[key].current == null);

  const items = (keys: HealthKey[]) => keys.filter((key) => trends[key].current != null).map((key) => ({ trend: trends[key], color: COLORS[key] ?? "var(--series-run)", digits: DIGITS[key] ?? 0 }));
  const groups: ExplorerGroup[] = [
    { overline: "HERSTEL", title: "Hoe goed herstel je?", items: items(HERSTEL) },
    { overline: "CONDITIE EN BEWEGING", title: "Je dagelijkse basis", items: items(CONDITIE) },
    { overline: "LOOPVORM · APPLE WATCH", title: "Hoe je loopt", items: items(FORM_KEYS), notice: formStale ? <p className="p-notice">Twee maanden geen loopvorm ontvangen. Je Shortcut stuurt vermogen, paslengte, grondcontact en verticale beweging niet mee. Zie <b>docs/apple-shortcuts.md</b>.</p> : undefined },
  ];

  const visibleGroups = groups.filter((group) => group.items.length > 0 || group.notice);

  return <div className="c-shell"><main id="main-content" className="c-container"><CoachNav active="body" />
    <header className="p-head">
      <div><span className="p-overline">APPLE HEALTH</span><h1>Je lichaam</h1><p>Hoe je herstelt en waar je gewicht heen gaat, met wat je ermee doet.</p></div>
      <div className="p-head-note">{latest ? <>Laatste data <b>{fmtDay(latest, true)}</b>{ageDays != null && ageDays >= 2 ? ` · ${ageDays} dagen oud` : ""}</> : "Geen Health-data ontvangen"}</div>
    </header>

    {alert.level !== "ok" && <BodyAlert alert={alert} healthAgeDays={ageDays} />}
    {sleep.concern && <p className="p-notice">{sleep.detail}</p>}

    <section className="p-section p-advice-grid" aria-label="Analyse en tips">
      <AdviceCard card={advice.recovery} id="herstel" />
      <AdviceCard card={advice.weight} id="gewicht" />
    </section>

    <details className="p-fold">
      <summary><span>Alle metingen en grafieken</span><small>{visibleGroups.length + 1} onderdelen</small></summary>
      <MetricExplorer today={today} groups={visibleGroups} />
      <section className="p-section" id="gewichtgrafiek" aria-label="Gewichtsgrafiek">
        <WeightChartPanel points={weightRows.map((row) => ({ date: row.date, value: row.weightKg }))} today={today} />
      </section>
      <section className="p-section" aria-labelledby="coverage-title">
        <div className="p-section-head"><div><span className="p-overline">DATAKWALITEIT</span><h2 id="coverage-title">Wat komt er binnen uit Apple Health?</h2></div></div>
      <div className="p-card p-coverage"><table><thead><tr><th>Meting</th><th>Laatste waarde</th><th>Dagen met data (30 d)</th></tr></thead><tbody>{coverage.map((item) => <tr key={item.key} className={item.age == null || item.age > 14 ? "stale" : ""}><td>{item.label}</td><td>{item.lastDate ? `${fmtDay(item.lastDate, true)} (${item.age === 0 ? "vandaag" : `${item.age} d geleden`})` : "nooit ontvangen"}</td><td>{item.last30}</td></tr>)}</tbody></table></div>
      </section>
      <p className="p-fold-link"><Link href="/vorm">Training en herstel naast elkaar: belasting, fitness en verbanden →</Link></p>
    </details>
    <footer className="c-footer">PULSE / JOUW HARDLOOPCOACH <span>Strava × Apple Health</span></footer>
  </main></div>;
}
