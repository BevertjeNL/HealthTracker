import Link from "next/link";
import type { Metadata } from "next";
import { desc } from "drizzle-orm";
import { CoachNav } from "@/components/CoachNav";
import { PrChart } from "@/components/PrChart";
import { db } from "@/db";
import { activities } from "@/db/schema";
import { fmtDate, fmtDuration, fmtPace } from "@/lib/format";
import { buildRunStats, DAY_PARTS, localDay, WEEKDAYS, yearSlice, type PersonalRecord, type RunStats } from "@/lib/run-stats";
import { requirePageSession } from "@/lib/page-auth";

export const metadata: Metadata = { title: "Cijfers | Pulse" };
export const dynamic = "force-dynamic";

const n0 = (value: number) => Math.round(value).toLocaleString("nl-NL");
const n1 = (value: number) => value.toLocaleString("nl-NL", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const dayDate = (day: string) => fmtDate(new Date(`${day}T12:00:00Z`));
const monthName = (key: string) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" });
const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

function Delta({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  if (Math.abs(pct) < 3) return <span className="st-delta st-delta-flat">≈ gelijk</span>;
  return <span className={`st-delta ${pct > 0 ? "st-delta-up" : "st-delta-down"}`}>{pct > 0 ? "▲" : "▼"} {Math.abs(pct)}%</span>;
}

const ARROW = { up: "↗", down: "↘", flat: "→", unknown: "" };

function funTiles(fun: RunStats["fun"]) {
  const tiles = [
    { emoji: "🍌", value: `≈ ${n0(fun.bananas)}`, label: "bananen verbrand" },
    { emoji: "🧇", value: `≈ ${n0(fun.stroopwafels)}`, label: "stroopwafels verdiend" },
    { emoji: "👟", value: `≈ ${n0(fun.steps)}`, label: "stappen" },
    fun.heartbeats > 0 && { emoji: "💓", value: n0(fun.heartbeats), label: "hartslagen tijdens het lopen" },
    { emoji: "🎧", value: `≈ ${n0(fun.songs)}`, label: "liedjes van 3,5 minuut" },
    { emoji: "🏟️", value: n0(fun.trackLaps), label: "rondjes atletiekbaan" },
    { emoji: "🌊", value: `${n1(fun.afsluitdijk)}×`, label: "de Afsluitdijk" },
    { emoji: "🌍", value: `${fun.earthPct.toLocaleString("nl-NL", { maximumFractionDigits: 2 })}%`, label: "van de aarde rond" },
    fun.domtoren >= 1 && { emoji: "⛪", value: `${n0(fun.domtoren)}×`, label: "de Domtoren op" },
    fun.everests >= 0.1 && { emoji: "🏔️", value: `${fun.everests.toLocaleString("nl-NL", { maximumFractionDigits: 2 })}×`, label: "de Mount Everest op" },
    { emoji: "🦥", value: `${n0(fun.slothDays)} dagen`, label: "had een luiaard nodig" },
    { emoji: "⚡", value: `${n1(fun.boltHours)} uur`, label: "had Usain Bolt nodig op topsnelheid" },
    { emoji: "🌅", value: `${String(fun.earliestHour).padStart(2, "0")}:00`, label: "vroegste start" },
    { emoji: "🌙", value: `${String(fun.latestHour).padStart(2, "0")}:00`, label: "laatste start" },
  ];
  return tiles.filter((tile) => !!tile);
}

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ jaar?: string }> }) {
  await requirePageSession();
  const rows = await db.select().from(activities).orderBy(desc(activities.startDate));
  const runs = rows.map((row) => ({ id: row.id, startDate: row.startDate, distanceM: row.distanceM, movingTimeS: row.movingTimeS, elevationGainM: row.elevationGainM, avgPaceMinPerKm: row.avgPaceMinPerKm, avgHeartRate: row.avgHeartRate, name: row.name, raw: row.raw }));
  const now = new Date();
  const all = buildRunStats(runs, now);
  const thisYear = Number(localDay(now).slice(0, 4));
  const years = all ? all.years.map((y) => y.year).reverse() : [];
  const asked = Number((await searchParams).jaar);
  const year = years.includes(asked) ? asked : null;
  const slice = year === null ? null : yearSlice(runs, year, now);
  const stats = slice ? buildRunStats(slice.runs, slice.now) : all;
  return <div className="c-shell"><main id="main-content" className="c-container"><CoachNav active="stats" />
    <header className="p-head"><div><span className="p-overline">JE LOOPCIJFERS</span><h1>{year === null ? "Cijfers" : `Wrap-up ${year}`}</h1></div></header>
    {all && <nav className="p-chips" aria-label="Periode"><Link href="/stats" aria-current={year === null ? "true" : undefined}>Alle jaren</Link>{years.map((y) => <Link key={y} href={`/stats?jaar=${y}`} aria-current={year === y ? "true" : undefined}>{y === thisYear ? `Wrap-up ${y}` : y}</Link>)}</nav>}
    {!all ? <section className="c-empty"><h2>Nog geen runs gevonden.</h2><p>Verbind Strava en synchroniseer je runs om je cijfers te zien.</p><Link href="/runs" className="c-button">Naar mijn runs</Link></section>
      : !stats ? <section className="c-empty"><h2>Nog geen runs in {year}.</h2></section>
      : <Stats stats={stats} all={all} year={year} />}
    <footer className="c-footer">PULSE / JOUW HARDLOOPCOACH <span>Strava × Apple Health</span></footer>
  </main></div>;
}

/** year = null: everything ever; otherwise the wrap-up of that year, built from its runs only. */
function Stats({ stats, all, year }: { stats: RunStats; all: RunStats; year: number | null }) {
  const { journey, fun, records, streaks } = stats;
  const allTime = year === null;
  const thisYear = Number(all.todayText.slice(0, 4));
  const isCurrent = year === thisYear;
  const current = all.years.find((y) => y.year === (year ?? thisYear))!;
  const previous = all.years.find((y) => y.year === current.year - 1) ?? null;
  const maxYear = Math.max(...all.years.map((y) => Math.max(y.km, 1)));
  const maxMonth = Math.max(1, ...all.years.flatMap((y) => y.months));
  const maxCompare = Math.max(1, ...current.months, ...(previous?.months ?? []));
  const maxWeek = Math.max(1, ...all.trend.weeks.map((w) => w.km));
  const maxWeekday = Math.max(1, ...stats.weekdayRuns);
  const maxPart = Math.max(1, ...stats.dayPartRuns);
  const maxBucket = Math.max(1, ...stats.buckets.map((b) => b.runs));
  const nowMonth = Number(all.todayText.slice(5, 7)) - 1;
  // A running year is compared with the same date a year earlier, a finished year with the whole year.
  const before = previous ? (isCurrent ? previous.ytdKm : previous.km) : 0;
  const yearDelta = !allTime && before > 0 ? Math.round(((current.km - before) / before) * 100) : null;
  const comparisons = isCurrent ? all.comparisons.filter((item) => item.previous.runs > 0) : [];
  const yearBests = allTime ? [] : all.personalRecords.flatMap((pr) => { const best = pr.years.find((y) => y.year === year); return best ? [{ name: pr.name, label: pr.label, best, record: best.day === pr.best.day }] : []; });
  return <>
    <section className="st-hero" aria-label="Totaal">
      <div className="st-hero-main"><span className="c-overline">{allTime ? `SINDS ${dayDate(stats.firstDay).toUpperCase()}` : isCurrent ? `${year} TOT NU` : year}</span><strong>{n0(stats.totalKm)}<small> km</small></strong><p>{n0(stats.totalRuns)} runs · gem. {n1(stats.avgKmPerRun)} km{stats.avgPace ? ` · ${fmtPace(stats.avgPace)}` : ""}</p>
        {yearDelta !== null && previous && <p><Delta pct={yearDelta} /> {previous.year}: {n0(before)} km</p>}
        {stats.persona && <div className="st-persona"><b>{stats.persona.title}</b><span>{stats.persona.text}</span></div>}</div>
      <div className="st-hero-side"><div className="st-chip st-chip-lime"><strong>{n1(fun.daysOnTheMove * 24)}</strong><span>uur onderweg</span></div><div className="st-chip st-chip-sky"><strong>{n0(stats.totalElev)}</strong><span>hoogtemeters</span></div><div className="st-chip st-chip-pink"><strong>{n1(fun.marathons)}</strong><span>marathons</span></div></div>
      <div className="st-journey"><div className="st-journey-top"><span>Vanaf Amsterdam{journey.reached ? ` voorbij ${journey.reached.name}` : ""}</span>{journey.next && <span><b>{journey.next.name}</b> over {n0(journey.kmToNext)} km</span>}</div><div className="st-bar" role="img" aria-label={`${journey.progressPct} procent onderweg naar de volgende stop`}><i style={{ width: `${journey.progressPct}%` }} /></div></div>
    </section>

    {comparisons.length > 0 && <section className="st-section" aria-labelledby="st-vs"><div className="c-section-heading"><div><h2 id="st-vs">Nu tegenover eerder</h2></div></div>
      <div className="st-grid st-grid-4">{comparisons.map((item, i) => <article className={`st-card st-c${i + 1}`} key={item.label}><span className="st-card-label">{item.label}</span><strong className="st-big">{n1(item.current.km)} <small>km</small></strong><Delta pct={item.deltaPct} /><p>was {n1(item.previous.km)} km</p></article>)}</div>
    </section>}

    {allTime && <>
    <section className="st-section" aria-labelledby="st-years"><div className="c-section-heading"><div><h2 id="st-years">Per jaar</h2></div></div>
      <div className="st-years">{all.years.map((y) => <div className="st-year-row" key={y.year}><b>{y.year}</b><div className="st-year-track"><i className="st-year-bar" style={{ width: `${(y.km / maxYear) * 100}%` }} />{y.year === thisYear && <i className="st-year-ytd" style={{ width: `${(y.ytdKm / maxYear) * 100}%` }} />}</div><strong>{n0(y.km)} km</strong><span>{y.runs} runs · {n1(y.avgKmPerWeek)} km/week · gem. {n1(y.avgKmPerRun)} km{y.avgPace ? ` · ${fmtPace(y.avgPace)}` : ""}</span></div>)}</div>
    </section>

    <section className="st-section" aria-labelledby="st-months"><div className="c-section-heading"><div><h2 id="st-months">Per maand</h2></div></div>
      <div className="st-months-wrap"><div className="st-months" role="table" aria-label="Kilometers per maand per jaar"><span />{MONTHS.map((m) => <small key={m}>{m}</small>)}<small>totaal</small>{[...all.years].reverse().map((y) => { const best = Math.max(...y.months); return <div className="st-months-row" key={y.year}><b>{y.year}</b>{y.months.map((km, m) => { const future = y.year === thisYear && m > nowMonth; const level = future || km <= 0 ? 0 : Math.max(1, Math.ceil(Math.sqrt(km / maxMonth) * 5)); const isBest = !future && km > 0 && km === best; const isNow = y.year === thisYear && m === nowMonth; return <span key={m} className={`st-month st-lv${future ? "x" : level}${isBest ? " st-best" : ""}${isNow ? " st-now" : ""}`} title={future ? `${MONTHS[m]} ${y.year}: nog niet gelopen` : `${MONTHS[m]} ${y.year}: ${n1(km)} km${isBest ? " (beste maand van dat jaar)" : ""}`}>{future || km <= 0 ? "" : n0(km)}</span>; })}<strong className="st-month-total">{n0(y.km)}<small> km</small></strong></div>; })}</div></div>
      <div className="st-month-legend" aria-hidden><span>weinig</span>{[1, 2, 3, 4, 5].map((l) => <i key={l} className={`st-lv${l}`} />)}<span>veel</span><span className="st-month-key"><i className="st-best-key" /> beste maand van het jaar</span></div>
    </section>

    </>}

    {!allTime && previous && <section className="st-section" aria-labelledby="st-duo"><div className="c-section-heading"><div><h2 id="st-duo">Per maand</h2></div></div>
      <div className="st-months-wrap"><h3 className="st-sub">{current.year} tegenover {previous.year}</h3><div className="st-duo" role="img" aria-label={`Kilometers per maand in ${current.year} en ${previous.year}`}>{MONTHS.map((m, i) => <div key={m} className="st-duo-col"><div className="st-duo-bars"><i className="st-prev" style={{ height: `${(previous.months[i] / maxCompare) * 100}%` }} title={`${m} ${previous.year}: ${n1(previous.months[i])} km`} /><i className="st-cur" style={{ height: `${(current.months[i] / maxCompare) * 100}%` }} title={`${m} ${current.year}: ${n1(current.months[i])} km`} /></div><small>{m}</small></div>)}</div><div className="st-legend"><span><i className="st-cur" /> {current.year}</span><span><i className="st-prev" /> {previous.year}</span></div></div>
    </section>}

    {isCurrent && <>
    <section className="st-section" aria-labelledby="st-trend"><div className="c-section-heading"><div><h2 id="st-trend">Per week</h2></div></div>
      <div className="st-trend"><div className="st-weeks" role="img" aria-label="Kilometers per week over de laatste 26 weken">{all.trend.weeks.map((w, i) => <div key={w.end} className="st-week"><i className={i >= 14 ? "st-week-recent" : ""} style={{ height: `${Math.max(2, (w.km / maxWeek) * 100)}%` }} title={`Week tot ${dayDate(w.end)}: ${n1(w.km)} km in ${w.runs} runs`} /></div>)}</div>{all.trend.enough && <p className="st-trend-line">{ARROW[all.trend.direction]} {n1(all.trend.meanKmPerWeek)} km per week</p>}<small>26 weken</small></div>
    </section>
    </>}

    <section className="st-section" aria-labelledby="st-fun"><div className="c-section-heading"><div><h2 id="st-fun">Gek maar waar</h2></div></div>
      <div className="st-funs">{funTiles(fun).map((tile, i) => <article className={`st-card st-c${(i % 6) + 1}`} key={tile.label}><span className="st-emoji" aria-hidden>{tile.emoji}</span><strong>{tile.value}</strong><p>{tile.label}</p></article>)}</div>
    </section>

    <section className="st-section" aria-labelledby="st-days"><div className="c-section-heading"><div><h2 id="st-days">Wanneer</h2></div></div>
      <div className="st-grid st-grid-2">
        <article className="st-card st-c5"><span className="st-card-label">Per weekdag</span><div className="st-hbars">{WEEKDAYS.map((d, i) => <div className="st-hbar" key={d}><span>{d.slice(0, 2)}</span><div><i className={i === stats.favoriteWeekday ? "st-hot" : ""} style={{ width: `${(stats.weekdayRuns[i] / maxWeekday) * 100}%` }} /></div><b>{stats.weekdayRuns[i]}</b></div>)}</div></article>
        <article className="st-card st-c6"><span className="st-card-label">Per dagdeel</span><div className="st-hbars">{DAY_PARTS.map((p, i) => <div className="st-hbar" key={p.label}><span className="st-wide">{p.label}</span><div><i className={i === stats.favoriteDayPart ? "st-hot" : ""} style={{ width: `${(stats.dayPartRuns[i] / maxPart) * 100}%` }} /></div><b>{stats.dayPartRuns[i]}</b></div>)}</div></article>
      </div>
      {isCurrent && <div className="st-heat-card"><div className="st-heat-head"><b>Het afgelopen jaar</b><span>{all.heatmapRunDays} loopdagen · {n0(all.heatmapKm)} km</span></div><div className="st-heat-scroll"><div className="st-heat-months">{all.heatmapMonths.map((m, i) => <span key={i}>{m}</span>)}</div><div className="st-heat" role="img" aria-label={`${all.heatmapRunDays} loopdagen in de afgelopen 53 weken`}>{all.heatmap.map((col, c) => <div key={c}>{col.map((cell) => <i key={cell.day} className={`st-h${cell.future ? "x" : cell.level}`} title={cell.future ? "" : `${dayDate(cell.day)}: ${cell.km > 0 ? `${n1(cell.km)} km` : "rust"}`} />)}</div>)}</div></div><div className="st-heat-legend"><small>rust</small><i className="st-h0" /><i className="st-h1" /><i className="st-h2" /><i className="st-h3" /><i className="st-h4" /><small>15+ km</small></div></div>}
      <div className="st-grid st-grid-4 st-streaks">
        {isCurrent && <article className="st-card st-c1"><span className="st-card-label">Serie nu</span><strong className="st-big">{all.streaks.currentDays} <small>{all.streaks.currentDays === 1 ? "dag" : "dagen"}</small></strong><p>{all.streaks.currentWeeks} {all.streaks.currentWeeks === 1 ? "week" : "weken"} op rij</p></article>}
        <article className="st-card st-c2"><span className="st-card-label">Langste serie</span><strong className="st-big">{streaks.longestDays.length} <small>{streaks.longestDays.length === 1 ? "dag" : "dagen"}</small></strong><p>{streaks.longestWeeks.length} weken</p></article>
        <article className="st-card st-c3"><span className="st-card-label">Langste pauze</span><strong className="st-big">{streaks.longestBreak.days} <small>dagen</small></strong>{streaks.longestBreak.days > 0 && <p>vanaf {dayDate(streaks.longestBreak.from)}</p>}</article>
        {!allTime && <article className="st-card st-c4"><span className="st-card-label">Loopdagen</span><strong className="st-big">{streaks.thisYearRunDays} <small>dagen</small></strong><p>{Math.round(streaks.thisYearShare * 100)}% van de dagen · {Math.round(stats.weekendShare * 100)}% km in het weekend</p></article>}
      </div>
    </section>

    {yearBests.length > 0 && <section className="st-section" aria-labelledby="st-best"><div className="c-section-heading"><div><h2 id="st-best">Snelste van {year}</h2></div></div>
      <div className="st-funs">{yearBests.map((item, i) => <article className={`st-card st-c${(i % 6) + 1}`} key={item.name}><span className="st-card-label">{item.label}</span><strong>{fmtDuration(item.best.timeS)}</strong><p>{item.record ? "🏆 PR · " : ""}{dayDate(item.best.day)}</p></article>)}</div>
    </section>}

    {allTime && stats.personalRecords.length > 0 && <section className="st-section" aria-labelledby="st-prs"><div className="c-section-heading"><div><h2 id="st-prs">PR&apos;s</h2></div></div>
      <div className="pr-list">{stats.personalRecords.map((pr) => <PrCard pr={pr} key={pr.name} />)}</div>
    </section>}

    <section className="st-section" aria-labelledby="st-records"><div className="c-section-heading"><div><h2 id="st-records">Records</h2></div></div>
      <div className="st-grid st-grid-3">
        {records.longest && <article className="st-card st-trophy"><span className="st-emoji" aria-hidden>🏅</span><span className="st-card-label">Langste run</span><strong className="st-big">{n1(records.longest.km)} <small>km</small></strong><p>{records.longest.name || "Hardlooptraining"} · {dayDate(records.longest.day)}</p></article>}
        {records.bestWeek && <article className="st-card st-trophy"><span className="st-emoji" aria-hidden>📅</span><span className="st-card-label">Beste week</span><strong className="st-big">{n1(records.bestWeek.km)} <small>km</small></strong><p>Week vanaf {dayDate(records.bestWeek.from)}</p></article>}
        {records.bestMonth && <article className="st-card st-trophy"><span className="st-emoji" aria-hidden>🗓️</span><span className="st-card-label">Beste maand</span><strong className="st-big">{n0(records.bestMonth.km)} <small>km</small></strong><p>{monthName(records.bestMonth.month)}</p></article>}
        {records.longestTime && <article className="st-card st-trophy"><span className="st-emoji" aria-hidden>⏱️</span><span className="st-card-label">Langste tijd onderweg</span><strong className="st-big">{fmtDuration(records.longestTime.timeS)}</strong><p>{n1(records.longestTime.km)} km · {dayDate(records.longestTime.day)}</p></article>}
        {records.climb && <article className="st-card st-trophy"><span className="st-emoji" aria-hidden>⛰️</span><span className="st-card-label">Meeste hoogtemeters</span><strong className="st-big">{n0(records.climb.elev)} <small>m</small></strong><p>{records.climb.name || "Hardlooptraining"} · {dayDate(records.climb.day)}</p></article>}
        {records.bestDay && records.bestDay.km > (records.longest?.km ?? 0) + 0.05 && <article className="st-card st-trophy"><span className="st-emoji" aria-hidden>✌️</span><span className="st-card-label">Meeste km op één dag</span><strong className="st-big">{n1(records.bestDay.km)} <small>km</small></strong><p>{dayDate(records.bestDay.day)}</p></article>}
      </div>
    </section>

    <section className="st-section" aria-labelledby="st-dist"><div className="c-section-heading"><div><h2 id="st-dist">Afstanden</h2></div></div>
      <div className="st-buckets">{stats.buckets.map((b) => <div className="st-hbar" key={b.label}><span>{b.label}</span><div><i style={{ width: `${(b.runs / maxBucket) * 100}%` }} /></div><b>{b.runs}</b></div>)}</div>
    </section>
  </>;
}

function PrCard({ pr }: { pr: PersonalRecord }) {
  const { target, sinceFirst } = pr;
  const fmtGap = (seconds: number) => (seconds < 10 ? seconds.toLocaleString("nl-NL", { maximumFractionDigits: 1 }) : n0(seconds));
  return <article className="st-card pr-card">
    <div className="pr-top"><div><span className="st-card-label">{pr.label}</span><strong className="st-big">{fmtDuration(pr.best.timeS)}</strong><p>{fmtPace(pr.best.pace)} · {dayDate(pr.best.day)}{pr.best.runName ? ` · ${pr.best.runName}` : ""}</p></div>
      <div className="pr-meta"><b>{pr.count}×</b><small>gelopen</small></div></div>
    {sinceFirst && <p className="pr-progress">▲ <b>{fmtDuration(sinceFirst.gainS)}</b> sneller dan in {sinceFirst.fromDay.slice(0, 4)}</p>}
    {target && <div className="pr-goal"><span>Volgende mijlpaal</span><strong>onder {fmtDuration(target.timeS)}</strong><small>nog {target.gapS < 60 ? `${n0(target.gapS)} s` : fmtDuration(target.gapS)} · {fmtGap(target.paceGapS)} s/km</small></div>}
    {pr.chart ? <PrChart pr={pr} /> : null}
    <table className="pr-years"><thead><tr><th>Jaar</th><th>Beste tijd</th><th>Tempo</th><th>Keer</th></tr></thead><tbody>{pr.years.map((y, i) => { const before = i > 0 ? pr.years[i - 1] : null; const diff = before ? y.timeS - before.timeS : null; return <tr key={y.year} className={y.day === pr.best.day ? "pr-best" : ""}><td>{y.year}</td><td>{fmtDuration(y.timeS)}{diff !== null && Math.abs(diff) >= 1 && <small className={diff < 0 ? "pr-up" : "pr-down"}> {diff < 0 ? "▲" : "▼"} {fmtDuration(Math.abs(diff))}</small>}</td><td>{fmtPace(y.pace)}</td><td>{y.count}</td></tr>; })}</tbody></table>
  </article>;
}
