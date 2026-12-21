import Link from "next/link";
import type { CalendarDay, CalendarEntry, CalendarMonth } from "@/lib/race-calendar";

const HEAD = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
export const TONE_NAME: Record<string, string> = { easy: "Rustig", long: "Lange loop", quality: "Tempo", race: "Wedstrijd", rest: "Rust" };
const km = (value: number) => value.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
const link = (month: string, day?: string) => `/goal?maand=${month}${day ? `&dag=${day}` : ""}${day ? "#dag" : ""}`;

function Chip({ entry }: { entry: CalendarEntry }) {
  if (entry.kind === "done") return <span className="k-chip k-chip-done" title={`${entry.title} · ${km(entry.km)} km`}><i aria-hidden="true">✓</i><b>{km(entry.km)}</b></span>;
  if (entry.kind === "race") return <span className="k-chip k-chip-race" title={entry.title}><i aria-hidden="true">⚑</i><b>{entry.title}</b></span>;
  return <span className={`k-chip k-chip-${entry.tone}`} title={entry.title}><b>{TONE_NAME[entry.tone] ?? entry.title}</b></span>;
}

function Cell({ day, month, selected }: { day: CalendarDay; month: string; selected: boolean }) {
  const label = `${day.date}${day.entries.length ? `: ${day.entries.map((entry) => entry.kind === "done" ? `gelopen ${km(entry.km)} km` : entry.kind === "race" ? entry.title : TONE_NAME[entry.tone]).join(", ")}` : ""}`;
  return <Link href={link(month, day.date)} scroll className={`k-day${day.inMonth ? "" : " is-out"}${day.isToday ? " is-today" : ""}${selected ? " is-selected" : ""}${day.isPast ? " is-past" : ""}`} aria-label={label} aria-current={day.isToday ? "date" : undefined}>
    <span className="k-num">{day.day}</span>
    <span className="k-chips">{day.entries.map((entry, index) => <Chip entry={entry} key={`${entry.kind}-${index}`} />)}</span>
  </Link>;
}

export function RaceCalendar({ data, selected }: { data: CalendarMonth; selected: string | null }) {
  return <div className="k-cal">
    <div className="k-cal-head">
      <Link href={link(data.prev)} aria-label="Vorige maand" className="k-nav">‹</Link>
      <div><h2>{data.label}</h2><p>{data.runs > 0 ? `${data.runs} ${data.runs === 1 ? "run" : "runs"} · ${km(data.km)} km` : "Nog geen runs deze maand"}</p></div>
      <div className="k-cal-actions">{!data.isCurrent && <Link href="/goal" className="k-today">Vandaag</Link>}<Link href={link(data.next)} aria-label="Volgende maand" className="k-nav">›</Link></div>
    </div>
    <div className="k-grid" role="grid" aria-label={data.label}>
      {HEAD.map((name) => <span className="k-dow" key={name} role="columnheader">{name}</span>)}
      <span className="k-dow k-dow-sum" role="columnheader">Km</span>
      {data.weeks.map((week) => <div className="k-row" role="row" key={week.days[0].date}>
        {week.days.map((day) => <Cell key={day.date} day={day} month={data.month} selected={selected === day.date} />)}
        <span className="k-weekkm" aria-label="Kilometers deze week">{week.km > 0 ? km(week.km) : ""}</span>
      </div>)}
    </div>
    <ul className="k-legend" aria-label="Legenda"><li><i className="k-chip k-chip-done">✓</i>Gelopen</li><li><i className="k-chip k-chip-easy" />Rustig</li><li><i className="k-chip k-chip-quality" />Tempo</li><li><i className="k-chip k-chip-long" />Lange loop</li><li><i className="k-chip k-chip-race">⚑</i>Wedstrijd</li></ul>
  </div>;
}
