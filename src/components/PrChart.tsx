import type { PersonalRecord } from "@/lib/run-stats";
import { fmtDuration } from "@/lib/format";

const W = 360;
const H = 210;
const PAD = { l: 52, r: 12, t: 32, b: 26 };

const dayOfYear = (day: string) => {
  const t = Date.parse(`${day}T12:00:00Z`);
  const start = Date.parse(`${day.slice(0, 4)}-01-01T12:00:00Z`);
  return (t - start) / (365 * 86_400_000);
};

// One column per year that has runs (empty years are left out), faster is higher.
// Faint dots are all attempts, the line connects the best of each year, the dashed line is the next milestone.
export function PrChart({ pr }: { pr: PersonalRecord }) {
  const years = [...new Set(pr.efforts.map((effort) => Number(effort.day.slice(0, 4))))].sort((a, b) => a - b);
  const cw = (W - PAD.l - PAD.r) / years.length;
  const slow = Math.max(...pr.efforts.map((effort) => effort.timeS));
  const fast = Math.min(pr.best.timeS, pr.target?.timeS ?? Infinity);
  const span = Math.max(slow - fast, 1);
  const x = (day: string) => PAD.l + years.indexOf(Number(day.slice(0, 4))) * cw + cw * (0.12 + 0.76 * Math.min(dayOfYear(day), 1));
  const y = (timeS: number) => PAD.t + ((timeS - fast) / span) * (H - PAD.t - PAD.b);
  const yearBest = pr.years.map((entry) => ({ ...entry, px: x(entry.day), py: y(entry.timeS) }));
  const ticks = [fast, fast + span / 2, slow];
  const bestX = x(pr.best.day);
  const first = yearBest[0];
  return <svg className="pr-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${pr.label}: record ${fmtDuration(pr.best.timeS)}${pr.target ? `, volgende mijlpaal ${fmtDuration(pr.target.timeS)}` : ""}. Beste tijd per jaar: ${pr.years.map((entry) => `${entry.year} ${fmtDuration(entry.timeS)}`).join(", ")}.`}>
    {ticks.map((tick, i) => <g key={i}><line className="pr-grid" x1={PAD.l} x2={W - PAD.r} y1={y(tick)} y2={y(tick)} /><text className="pr-axis-label" x={PAD.l - 6} y={y(tick) + 4} textAnchor="end">{fmtDuration(Math.round(tick))}</text></g>)}
    {years.map((year, i) => <g key={year}>{i > 0 && <line className="pr-grid pr-grid-v" x1={PAD.l + i * cw} x2={PAD.l + i * cw} y1={PAD.t} y2={H - PAD.b} />}<text className="pr-year" x={PAD.l + i * cw + cw / 2} y={H - 8} textAnchor="middle">{year}</text></g>)}
    {pr.target && <g><line className="pr-target" x1={PAD.l} x2={W - PAD.r} y1={y(pr.target.timeS)} y2={y(pr.target.timeS)} /><text className="pr-target-label" x={PAD.l + 4} y={y(pr.target.timeS) - 6} textAnchor="start">Doel {fmtDuration(pr.target.timeS)}</text></g>}
    {pr.efforts.map((effort, i) => <circle key={i} className="pr-dot" cx={x(effort.day)} cy={y(effort.timeS)} r="3"><title>{`${effort.day}: ${fmtDuration(effort.timeS)}`}</title></circle>)}
    {yearBest.length > 1 && <polyline className="pr-line" points={yearBest.map((entry) => `${entry.px.toFixed(1)},${entry.py.toFixed(1)}`).join(" ")} />}
    {yearBest.map((entry) => <circle key={entry.year} className={entry.day === pr.best.day ? "pr-rec pr-rec-now" : "pr-rec"} cx={entry.px} cy={entry.py} r={entry.day === pr.best.day ? 6 : 4.5}><title>{`Beste van ${entry.year}: ${fmtDuration(entry.timeS)}`}</title></circle>)}
    {first && first.day !== pr.best.day && <text className="pr-point-label" x={first.px} y={first.py - 11} textAnchor="start">{fmtDuration(first.timeS)}</text>}
    <text className="pr-point-label pr-point-best" x={Math.min(bestX + 8, W - PAD.r)} y={y(pr.best.timeS) - 12} textAnchor="end">{fmtDuration(pr.best.timeS)}</text>
  </svg>;
}
