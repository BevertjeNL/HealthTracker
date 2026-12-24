"use client";

import { startTransition, useActionState, useState } from "react";
import { saveTrainingGoalAction, type GoalActionState } from "@/app/goal/actions";
import { daysBetween, GOAL_DISTANCES, paceText, raceTimeS, timeFromParts, type SavedRace } from "@/lib/goal-plan";
import { clockText, judgeTargetTime, type TargetProfile } from "@/lib/goal-time";
import { TargetAdvice } from "@/components/TargetAdvice";

const initial: GoalActionState = { message: "", ok: false };
const parts = (total: number | null) => total == null ? ["", "", ""] : [total >= 3600 ? String(Math.floor(total / 3600)) : "", String(Math.floor((total % 3600) / 60)), String(total % 60).padStart(2, "0")];

export function GoalEditor({ goal, defaultDate, today, minDate, maxDate, profiles }: { goal: SavedRace | null; defaultDate: string; today: string; minDate: string; maxDate: string; profiles: TargetProfile[] }) {
  const [name, setName] = useState(goal?.name ?? "");
  const [distanceM, setDistanceM] = useState(goal?.distanceM ?? 21097);
  const [date, setDate] = useState(goal?.raceDate ?? defaultDate);
  const [[hours, minutes, seconds], setTime] = useState(() => parts(goal ? raceTimeS(goal) : null));
  // Controlled fields plus a manual submit: a form action would reset the fields, also after a validation error.
  const [state, formAction, pending] = useActionState(async (previous: GoalActionState, data: FormData) => {
    const result = await saveTrainingGoalAction(previous, data);
    if (result.ok && !goal) { setName(""); setDate(""); setTime(["", "", ""]); }
    return result;
  }, initial);

  const total = timeFromParts(hours, minutes, seconds) || null;
  const profile = profiles.find((item) => item.distanceM === distanceM) ?? null;
  const weeks = date ? daysBetween(date, today) / 7 : 0;
  const judgment = profile && total ? judgeTargetTime(profile, total, weeks) : null;
  const field = (label: string, key: "targetH" | "targetM" | "targetS", value: string, index: number, placeholder: string) => <label>
    <input type="text" name={key} inputMode="numeric" pattern="[0-9]{1,3}" maxLength={3} autoComplete="off" placeholder={placeholder} value={value} onChange={(event) => { const next: [string, string, string] = [hours, minutes, seconds]; next[index] = event.target.value.replace(/\D/g, ""); setTime(next); }} />
    <span>{label}</span>
  </label>;

  return <form className="k-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); startTransition(() => formAction(data)); }}>
    {goal && <input type="hidden" name="id" value={goal.id} />}
    <label className="k-field">Datum<input type="date" name="raceDate" required min={minDate} max={maxDate} value={date} onChange={(event) => setDate(event.target.value)} /></label>
    <label className="k-field">Afstand<select name="distanceM" value={distanceM} onChange={(event) => setDistanceM(Number(event.target.value))}>{GOAL_DISTANCES.map((item) => <option key={item.meters} value={item.meters}>{item.label}</option>)}</select></label>
    <label className="k-field">Naam (optioneel)<input type="text" name="name" maxLength={60} autoComplete="off" placeholder="NN Zandvoort Halve" value={name} onChange={(event) => setName(event.target.value)} /></label>
    <fieldset className="k-time"><legend>Doeltijd</legend>
      {field("uur", "targetH", hours, 0, "–")}
      {field("min", "targetM", minutes, 1, "–")}
      {field("sec", "targetS", seconds, 2, "–")}
      {total && <p>{paceText(Math.round(total / (distanceM / 1000)))}/km</p>}
    </fieldset>
    {profile && <div className="k-ref">
      {judgment && <TargetAdvice judgment={judgment} />}
      <p>{profile.predictedS != null ? <>Nu geschat: <b>{clockText(profile.predictedS)}</b></> : "Nog te weinig runs voor een schatting."}{profile.best && <> · Je beste afgelopen jaar: <b>{clockText(profile.best.timeS)}</b></>}</p>
      {profile.basis && <p className="k-ref-basis">Schatting uit {(profile.basis.distanceM / 1000).toLocaleString("nl-NL", { maximumFractionDigits: 1 })} km in {clockText(profile.basis.timeS)}{profile.basis.race ? " (wedstrijd)" : " (training, in een wedstrijd kan het sneller)"}.</p>}
      {judgment?.suggestedS != null && <button type="button" className="k-suggest" onClick={() => setTime(parts(judgment.suggestedS) as [string, string, string])}>Neem {clockText(judgment.suggestedS)} over</button>}
    </div>}
    <button type="submit" className="k-save" disabled={pending}>{pending ? "Opslaan…" : goal ? "Wijzigingen opslaan" : "Wedstrijd toevoegen"}</button>
    {state.message && <p className={state.ok ? "k-ok" : "k-error"} role={state.ok ? "status" : "alert"}>{state.message}</p>}
  </form>;
}
