import Link from "next/link";
import { dateText } from "@/lib/goal-plan";
import type { CalendarDay, CalendarMonth } from "@/lib/race-calendar";

const HEAD = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
export const TONE_NAME: Record<string, string> = { easy: "Rustig", long: "Lange loop", quality: "Tempo", race: "Wedstrijd", rest: "Rust" };
const km = (value: number) => value.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
const shortDistance = (meters: number) => (meters === 21097 ? "21,1" : String(meters / 1000));

function Cell({ day, start, selected }: { day: CalendarDay; start: string; selected: boolean }) {
  if (!day.inMonth) return <span className="k-blank" />;
  const race = day.entries.find((entry) => entry.kind === "race");
  const done = day.entries.filter((entry) => entry.kind === "done");
  const plan = day.entries.find((entry) => entry.kind === "plan");
  const state = race ? "race" : done.length ? "done" : plan?.kind === "plan" ? `plan-${plan.tone}` : "empty";
  const doneKm = done.reduce((sum, entry) => sum + (entry.kind === "done" ? entry.km : 0), 0);
  const label = [dateText(day.date), race?.kind === "race" ? `wedstrijd ${race.title}` : null, done.length ? `gelopen ${km(doneKm)} km` : null, plan?.kind === "plan" ? `gepland: ${TONE_NAME[plan.tone]}` : null].filter(Boolean).join(", ");
  return <Link href={`/goal?maand=${start}&dag=${day.date}#dag`} className={`k-cell k-cell-${state}${day.isToday ? " is-today" : ""}${selected ? " is-selected" : ""}${day.isPast ? " is-past" : ""}`} aria-label={label} aria-current={day.isToday ? "date" : undefined}>
    <span>{day.day}</span>
    {race?.kind === "race" ? <b><i aria-hidden="true">⚑</i>{shortDistance(race.distanceM)}</b> : done.length ? <b>{km(Math.round(doneKm))}</b> : null}
  </Link>;
}

/** Deze maand en de twee erna naast elkaar; wedstrijden staan ook met naam onder hun maand. */
export function RaceCalendar({ months, selected }: { months: CalendarMonth[]; selected: string | null }) {
  const first = months[0];
  return <div className="k-cal">
    <div className="k-cal-head">
      <ul className="k-legend" aria-label="Legenda"><li><i className="k-key k-cell-race" />Wedstrijd</li><li><i className="k-key k-cell-done" />Gelopen (km)</li><li><i className="k-key k-cell-plan-easy" />Rustig</li><li><i className="k-key k-cell-plan-quality" />Tempo</li><li><i className="k-key k-cell-plan-long" />Lange loop</li></ul>
      <div className="k-cal-actions">
        <Link href={`/goal?maand=${first.prev}`} aria-label="Een maand terug" className="k-nav">‹</Link>
        {!first.isCurrent && <Link href="/goal" className="k-today">Vandaag</Link>}
        <Link href={`/goal?maand=${first.next}`} aria-label="Een maand vooruit" className="k-nav">›</Link>
      </div>
    </div>
    <div className="k-months">{months.map((data) => {
      const races = data.weeks.flatMap((week) => week.days).filter((day) => day.inMonth).flatMap((day) => day.entries.flatMap((entry) => entry.kind === "race" ? [{ date: day.date, entry }] : []));
      return <section className="k-month" key={data.month} aria-label={data.label}>
        <h2>{data.label}{data.runs > 0 && <small>{km(data.km)} km</small>}</h2>
        <div className="k-grid">
          {HEAD.map((name) => <span className="k-dow" key={name} aria-hidden="true">{name}</span>)}
          {data.weeks.flatMap((week) => week.days).map((day) => <Cell key={day.date} day={day} start={first.month} selected={selected === day.date} />)}
        </div>
        {races.length > 0 && <ul className="k-month-races">{races.map(({ date, entry }) => <li key={entry.id}><Link href={`/goal?maand=${first.month}&dag=${date}#dag`}><i aria-hidden="true">⚑</i><b>{entry.title}</b><span>{dateText(date)}</span></Link></li>)}</ul>}
      </section>;
    })}</div>
  </div>;
}
