import type { PersonalRecord } from "@/lib/run-stats";
import { fmtDuration } from "@/lib/format";

const W = 320;
const H = 120;
const PAD = { l: 8, r: 8, t: 10, b: 14 };

// Every effort as a dot, the record as a step line that only drops when a new record is set. Faster is higher.
export function PrChart({ pr }: { pr: PersonalRecord }) {
  const times = pr.efforts.map((effort) => Date.parse(`${effort.day}T12:00:00Z`));
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const slow = Math.max(...pr.efforts.map((effort) => effort.timeS));
  const fast = pr.best.timeS;
  const x = (day: string) => PAD.l + (t1 === t0 ? 0.5 : (Date.parse(`${day}T12:00:00Z`) - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const y = (timeS: number) => PAD.t + (slow === fast ? 0.5 : (timeS - fast) / (slow - fast)) * (H - PAD.t - PAD.b);
  const steps = pr.progression.map((effort, i) => `${i === 0 ? "M" : "L"}${x(effort.day).toFixed(1)},${y(pr.progression[Math.max(0, i - 1)].timeS).toFixed(1)} L${x(effort.day).toFixed(1)},${y(effort.timeS).toFixed(1)}`).join(" ");
  const last = `L${(W - PAD.r).toFixed(1)},${y(fast).toFixed(1)}`;
  const label = `${pr.label}: ${pr.efforts.length} tijden tussen ${fmtDuration(fast)} en ${fmtDuration(slow)}, record ${fmtDuration(fast)}`;
  return <svg className="pr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} preserveAspectRatio="none">
    {pr.efforts.map((effort, i) => <circle key={i} className="pr-dot" cx={x(effort.day)} cy={y(effort.timeS)} r="2.6"><title>{`${effort.day}: ${fmtDuration(effort.timeS)}`}</title></circle>)}
    <path className="pr-line" d={`${steps} ${last}`} />
    {pr.progression.map((effort, i) => <circle key={i} className={i === pr.progression.length - 1 ? "pr-rec pr-rec-now" : "pr-rec"} cx={x(effort.day)} cy={y(effort.timeS)} r={i === pr.progression.length - 1 ? 5 : 3.6}><title>{`Record ${effort.day}: ${fmtDuration(effort.timeS)}`}</title></circle>)}
  </svg>;
}
