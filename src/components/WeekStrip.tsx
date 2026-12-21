import Link from "next/link";
import type { CalendarWeek } from "@/lib/race-calendar";

const DAY_LETTERS = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
const TONE_LABEL: Record<string, string> = { easy: "Rustig", long: "Lang", quality: "Tempo", race: "Wedstrijd", rest: "Rust" };

/** Zeven dagen in één rij: gelopen, gepland, wedstrijd. De dag van je volgende run krijgt een ring. */
export function WeekStrip({ week, highlight }: { week: CalendarWeek; highlight: string | null }) {
  return <div className="k-strip" role="list" aria-label="Deze week">{week.days.map((day, index) => {
    const done = day.entries.find((entry) => entry.kind === "done");
    const race = day.entries.find((entry) => entry.kind === "race");
    const plan = day.entries.find((entry) => entry.kind === "plan");
    const state = race ? "race" : done ? "done" : plan?.kind === "plan" ? `plan-${plan.tone}` : "empty";
    const label = race ? "Wedstrijd" : done?.kind === "done" ? `${done.km.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km` : plan?.kind === "plan" ? TONE_LABEL[plan.tone] ?? "" : "";
    return <Link role="listitem" href={`/goal?maand=${day.date.slice(0, 7)}&dag=${day.date}#dag`} key={day.date} className={`k-strip-day k-${state}${day.isToday ? " is-today" : ""}${highlight === day.date ? " is-next" : ""}`} aria-current={day.isToday ? "date" : undefined}>
      <small>{DAY_LETTERS[index]}</small><b>{day.day}</b><span>{label}</span>
    </Link>;
  })}</div>;
}
