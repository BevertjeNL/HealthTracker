/**
 * What to type into the Work-out app on Apple Watch (custom workout), step by step, with the Dutch labels.
 * Built from the same numbers as the schedule, never parsed back from its text.
 */
export type WatchStep = { part: "Warming-up" | "Inspanning" | "Herstel" | "Cooling-down"; goal: string; alert: string };
export type WatchBlock = { repeat: number; steps: WatchStep[] };
/** Either a plain distance goal, or a custom workout of blocks. */
export type WatchPlan = { name: string; distance: string } | { name: string; blocks: WatchBlock[] };

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
export const watchKm = (km: number) => `Afstand ${km.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`;
export const watchTime = (seconds: number) => `Tijd ${clock(seconds)}`;
/** Pace alert as a range, fastest first. */
export const watchPace = (fast: number, slow: number) => `Tempo, bereik ${clock(fast)}–${clock(slow)} /km`;
export const NO_ALERT = "Geen";

export const warmUp = (goal: string): WatchBlock => ({ repeat: 1, steps: [{ part: "Warming-up", goal, alert: NO_ALERT }] });
export const coolDown = (goal: string): WatchBlock => ({ repeat: 1, steps: [{ part: "Cooling-down", goal, alert: NO_ALERT }] });
export const repeats = (repeat: number, work: { goal: string; alert: string }, rest?: string): WatchBlock => ({ repeat, steps: [{ part: "Inspanning", ...work }, ...(rest ? [{ part: "Herstel" as const, goal: rest, alert: NO_ALERT }] : [])] });
