/**
 * Pure recognition and assessment of a structured interval session (fast / relaxed / fast ...), as a watch workout
 * records it: one Strava lap per fast part and per recovery. Works on `activities.raw.laps`, so it also finds short
 * time-based reps (30-90 s) that kilometre splits and `run-structure.ts` (blocks of at least 300 m) cannot see.
 * No imports from run-analysis at runtime: run-analysis uses this module to classify a run.
 */

export type IntervalRep = { index: number; timeS: number; distanceM: number; paceSec: number; hr: number | null; maxHr: number | null; watts: number | null };
export type IntervalRecovery = { timeS: number; distanceM: number; paceSec: number; hr: number | null };

export type IntervalSession = {
  reps: IntervalRep[];
  recoveries: IntervalRecovery[];
  warmupS: number | null;
  cooldownS: number | null;
  workMedianS: number;
  restMedianS: number;
  fastPaceSec: number;
  recoveryPaceSec: number;
  /** s/km between recovery and fast parts */
  separationSec: number;
  /** pace last third of the reps minus first third; positive = slower at the end. */
  fadeSec: number;
  /** first rep minus the mean of the others; negative = started faster than the rest. */
  firstRepDeltaSec: number;
  /** slowest minus fastest rep */
  spreadSec: number;
  /** heart rate last third of the reps minus first third (null without heart rate on every rep) */
  hrBuildBpm: number | null;
  /** heart rate at the end of the last recoveries minus the first ones: positive = recovery fills up. */
  recoveryHrRiseBpm: number | null;
  peakHr: number | null;
  confidence: "hoog" | "matig";
};

type Lap = { timeS: number; distanceM: number; speed: number; hr: number | null; maxHr: number | null; watts: number | null };
type Block = { fast: boolean; laps: Lap[]; timeS: number; distanceM: number };

const MIN_REPS = 3;
const MIN_SEPARATION_SEC = 30;
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; };
const paceOf = (timeS: number, distanceM: number) => timeS / (distanceM / 1000);

function parseLapList(raw: Record<string, unknown>): Lap[] {
  if (!Array.isArray(raw.laps)) return [];
  return raw.laps.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const lap = item as Record<string, unknown>;
    const distanceM = num(lap.distance), timeS = num(lap.moving_time) ?? num(lap.elapsed_time);
    if (!distanceM || !timeS || distanceM < 20 || timeS < 5) return [];
    return [{ timeS, distanceM, speed: distanceM / timeS, hr: num(lap.average_heartrate), maxHr: num(lap.max_heartrate), watts: num(lap.average_watts) }];
  });
}

/** One-dimensional two-class split: the cut that minimises the within-class variance. */
function twoClassCut(values: number[]): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  let best: { cut: number; sse: number } | null = null;
  for (let index = 1; index < sorted.length; index++) {
    const low = sorted.slice(0, index), high = sorted.slice(index);
    const sse = low.reduce((sum, value) => sum + (value - mean(low)) ** 2, 0) + high.reduce((sum, value) => sum + (value - mean(high)) ** 2, 0);
    if (!best || sse < best.sse) best = { cut: (sorted[index - 1] + sorted[index]) / 2, sse };
  }
  return best?.cut ?? null;
}

export function detectTimedIntervals(raw: Record<string, unknown>): IntervalSession | null {
  const laps = parseLapList(raw);
  if (laps.length < 2 * MIN_REPS - 1) return null;
  // Auto-laps of 1 km or 1 mile are not a workout.
  const autoLap = (meters: number, tolerance: number) => laps.filter((lap) => Math.abs(lap.distanceM - meters) <= tolerance).length >= laps.length * 0.8;
  if (autoLap(1000, 60) || autoLap(1609, 80)) return null;

  const cut = twoClassCut(laps.map((lap) => lap.speed));
  if (cut == null) return null;
  const blocks: Block[] = [];
  for (const lap of laps) {
    const fast = lap.speed >= cut;
    const last = blocks.at(-1);
    if (last && last.fast === fast) { last.laps.push(lap); last.timeS += lap.timeS; last.distanceM += lap.distanceM; }
    else blocks.push({ fast, laps: [lap], timeS: lap.timeS, distanceM: lap.distanceM });
  }
  const firstFast = blocks.findIndex((block) => block.fast);
  const lastFast = blocks.length - 1 - [...blocks].reverse().findIndex((block) => block.fast);
  if (firstFast < 0) return null;
  const core = blocks.slice(firstFast, lastFast + 1);
  const repBlocks = core.filter((block) => block.fast);
  const recoveryBlocks = core.filter((block) => !block.fast);
  if (repBlocks.length < MIN_REPS || recoveryBlocks.length < repBlocks.length - 1) return null;
  if (repBlocks.some((block) => block.timeS < 10 || block.timeS > 900)) return null;

  const fastPaceSec = paceOf(repBlocks.reduce((sum, block) => sum + block.timeS, 0), repBlocks.reduce((sum, block) => sum + block.distanceM, 0));
  const recoveryPaceSec = paceOf(recoveryBlocks.reduce((sum, block) => sum + block.timeS, 0), recoveryBlocks.reduce((sum, block) => sum + block.distanceM, 0));
  const separationSec = recoveryPaceSec - fastPaceSec;
  if (separationSec < MIN_SEPARATION_SEC) return null;

  // a planned workout repeats its reps: most of them last about as long as the median one
  const workMedianS = median(repBlocks.map((block) => block.timeS));
  const regularShare = repBlocks.filter((block) => Math.abs(block.timeS - workMedianS) <= workMedianS * 0.25).length / repBlocks.length;
  if (regularShare < 0.7) return null;

  const hrOf = (block: Block) => {
    const withHr = block.laps.filter((lap) => lap.hr != null);
    const time = withHr.reduce((sum, lap) => sum + lap.timeS, 0);
    return time > 0 ? withHr.reduce((sum, lap) => sum + lap.hr! * lap.timeS, 0) / time : null;
  };
  const maxHrOf = (block: Block) => { const values = block.laps.map((lap) => lap.maxHr).filter((value): value is number => value != null); return values.length ? Math.max(...values) : null; };
  const wattsOf = (block: Block) => { const withW = block.laps.filter((lap) => lap.watts != null); const time = withW.reduce((sum, lap) => sum + lap.timeS, 0); return time > 0 ? withW.reduce((sum, lap) => sum + lap.watts! * lap.timeS, 0) / time : null; };

  const reps: IntervalRep[] = repBlocks.map((block, index) => ({ index: index + 1, timeS: block.timeS, distanceM: block.distanceM, paceSec: paceOf(block.timeS, block.distanceM), hr: hrOf(block), maxHr: maxHrOf(block), watts: wattsOf(block) }));
  const recoveries: IntervalRecovery[] = recoveryBlocks.map((block) => ({ timeS: block.timeS, distanceM: block.distanceM, paceSec: paceOf(block.timeS, block.distanceM), hr: hrOf(block) }));

  const third = Math.max(1, Math.floor(reps.length / 3));
  const group = (list: IntervalRep[]) => paceOf(list.reduce((sum, rep) => sum + rep.timeS, 0), list.reduce((sum, rep) => sum + rep.distanceM, 0));
  const fadeSec = group(reps.slice(-third)) - group(reps.slice(0, third));
  const firstRepDeltaSec = reps[0].paceSec - mean(reps.slice(1).map((rep) => rep.paceSec));
  const paces = reps.map((rep) => rep.paceSec);
  const hrAll = reps.every((rep) => rep.hr != null);
  const hrBuildBpm = hrAll ? mean(reps.slice(-third).map((rep) => rep.hr!)) - mean(reps.slice(0, third).map((rep) => rep.hr!)) : null;
  const recHr = recoveries.map((recovery) => recovery.hr);
  const recThird = Math.max(1, Math.floor(recoveries.length / 3));
  const recoveryHrRiseBpm = recoveries.length >= 3 && recHr.every((value) => value != null) ? mean(recHr.slice(-recThird) as number[]) - mean(recHr.slice(0, recThird) as number[]) : null;
  const peaks = reps.map((rep) => rep.maxHr).filter((value): value is number => value != null);
  const warmupS = firstFast > 0 ? blocks.slice(0, firstFast).reduce((sum, block) => sum + block.timeS, 0) : null;
  const cooldownS = lastFast < blocks.length - 1 ? blocks.slice(lastFast + 1).reduce((sum, block) => sum + block.timeS, 0) : null;

  return {
    reps, recoveries, warmupS, cooldownS, workMedianS, restMedianS: recoveries.length ? median(recoveries.map((recovery) => recovery.timeS)) : 0,
    fastPaceSec, recoveryPaceSec, separationSec, fadeSec, firstRepDeltaSec, spreadSec: Math.max(...paces) - Math.min(...paces), hrBuildBpm, recoveryHrRiseBpm,
    peakHr: peaks.length ? Math.max(...peaks) : null,
    confidence: reps.length >= 4 && separationSec >= 45 && regularShare >= 0.8 ? "hoog" : "matig",
  };
}

/* ---------- assessment ---------- */

export type IntervalAim = {
  /** Weeks until the next half marathon (null without a planned one). */
  weeksToRace: number | null;
  /** Threshold and 10 km pace in s/km when reliable zones exist. */
  thresholdPaceSec?: number | null;
  tenKPaceSec?: number | null;
};

export type IntervalPlan = { setup: string; why: string; longTerm: string };
export type IntervalAssessment = { headline: string; meaning: string; keep: string; improve: string; tone: "good" | "warning"; plan: IntervalPlan };

const pace = (sec: number) => { let min = Math.floor(sec / 60), s = Math.round(sec - min * 60); if (s === 60) { min += 1; s = 0; } return `${min}:${String(s).padStart(2, "0")}`; };
const dur = (sec: number) => { const rounded = Math.round(sec / 5) * 5; return rounded < 90 ? `${rounded} s` : `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")} min`; };
const sec = (value: number) => `${Math.round(Math.abs(value))} s/km`;

export function assessIntervalSession(session: IntervalSession, aim: IntervalAim): IntervalAssessment {
  const n = session.reps.length;
  const work = dur(session.workMedianS), rest = dur(session.restMedianS);
  const fading = session.fadeSec >= 8;
  const hotStart = !fading && session.firstRepDeltaSec <= -6;
  const uneven = !fading && !hotStart && session.spreadSec > 12;
  const fastRecovery = session.separationSec < 60;
  const fullRecovery = session.recoveryHrRiseBpm != null && session.recoveryHrRiseBpm >= 8;
  const hrNote = session.hrBuildBpm != null && session.hrBuildBpm >= 8 ? ` Je hartslag liep over de reeks ${Math.round(session.hrBuildBpm)} slagen op.` : "";
  const trendText = Math.abs(session.fadeSec) < 3 ? "De laatste herhalingen waren even snel als de eerste" : session.fadeSec > 0 ? `De laatste herhalingen waren ${sec(session.fadeSec)} langzamer dan de eerste` : `De laatste herhalingen waren ${sec(session.fadeSec)} sneller dan de eerste`;
  const meaning = `Snelle delen gemiddeld op ${pace(session.fastPaceSec)}/km, herstel op ${pace(session.recoveryPaceSec)}/km. ${trendText}; het verschil tussen je snelste en langzaamste herhaling was ${sec(session.spreadSec)}.${hrNote} Een intervaltraining beoordeel ik op de herhalingen, niet op het tempo of verval over de hele run.`;

  let improve: string;
  if (hotStart) improve = `Je eerste herhaling was ${sec(session.firstRepDeltaSec)} sneller dan de rest. Begin op het tempo van de laatste herhaling (${pace(session.reps.at(-1)!.paceSec)}/km) en bewaar de rest voor het einde.`;
  else if (fading) improve = `Je tempo zakte ${sec(session.fadeSec)} over de reeks. Kies een doeltempo dat je ook in herhaling ${n} haalt: ${pace(session.fastPaceSec + 4)}/km in plaats van ${pace(session.fastPaceSec)}/km.`;
  else if (fullRecovery) improve = `Je hartslag zakte aan het eind van het herstel ${Math.round(session.recoveryHrRiseBpm!)} slagen minder ver dan aan het begin. Loop het herstel rustiger of maak het 15 s langer.`;
  else if (fastRecovery) improve = `Het herstel lag maar ${sec(session.separationSec)} onder je snelle tempo. Ontspannen is hier echt joggen: ${pace(session.fastPaceSec + 70)}/km of langzamer, anders verlies je de kwaliteit van de volgende herhaling.`;
  else if (uneven) improve = `Je herhalingen liepen ${sec(session.spreadSec)} uit elkaar. Kies vooraf één doeltempo en corrigeer op de rondetijd van je horloge.`;
  else improve = "De uitvoering was strak. Verbeteren kan alleen nog door de prikkel te vergroten: zie de volgende training.";

  const keep = !fading && !hotStart && !uneven ? `Gelijkmatige herhalingen, binnen ${sec(session.spreadSec)} van elkaar. Houd dit doseren vast.` : fastRecovery || fullRecovery ? "Je haalde de reeks uit. Houd het schema vast en pas alleen het herstel aan." : "Je voerde het schema uit en haalde de snelle delen.";

  // next session: one lever at a time
  let setup: string, why: string;
  if (hotStart || fading || uneven) {
    setup = `Zelfde opzet: ${n} × ${work} snel met ${rest} herstel, maar start op ${pace(session.fastPaceSec + 4)}–${pace(session.fastPaceSec + 8)}/km.`;
    why = "Pas als je laatste herhaling binnen 4 s/km van de eerste blijft, is de reeks te verzwaren. Meer herhalingen op een tempo dat je niet vasthoudt, bouwt vermoeidheid op zonder meer snelheid.";
  } else if (fastRecovery || fullRecovery) {
    setup = `Zelfde ${n} × ${work}, herstel ${dur(session.restMedianS + 15)} en daarbij echt joggen (${pace(session.fastPaceSec + 70)}/km of langzamer).`;
    why = "Als je herstel werkt, blijft het tempo van de laatste herhaling gelijk aan de eerste. Dat is het doel; meer volume kan daarna.";
  } else if (session.workMedianS <= 90 && n < 12) {
    setup = `${n + 2} × ${work} snel met ${rest} herstel op ${pace(session.fastPaceSec)}/km of net sneller.`;
    why = "Je uitvoering was strak, dus je kunt volume toevoegen. Pas één ding per keer aan: nu het aantal, de volgende keer het herstel (10 s korter).";
  } else {
    setup = `${n} × ${dur(session.workMedianS + 15)} snel met ${rest} herstel op ${pace(session.fastPaceSec)}/km.`;
    why = "Je uitvoering was strak. Langere herhalingen op hetzelfde tempo vragen meer van je uithoudingsvermogen, en dat is wat je op de halve nodig hebt.";
  }

  const thresholdText = aim.thresholdPaceSec ? ` op drempeltempo (${pace(aim.thresholdPaceSec)}/km)` : " op drempeltempo (comfortabel zwaar, kort praten lukt nog net)";
  const short = session.workMedianS <= 90;
  let longTerm: string;
  const weeks = aim.weeksToRace;
  if (weeks != null && weeks < 3) longTerm = `Je halve is over ${weeks <= 1 ? "minder dan twee weken" : `${weeks} weken`}. Voeg niets nieuws toe: houd de scherpte met ${Math.max(4, Math.round(n * 0.6))} × ${work} op hetzelfde tempo en verlaag de rest van je volume.`;
  else if (weeks != null && weeks < 6) longTerm = `Nog ${weeks} weken tot je halve. Maak je harde training nu specifiek: 3 × 10 min op halvemarathontempo met 2 min herstel. ${short ? `Je korte herhalingen blijven alleen over als scherpte, één keer per twee weken.` : ""}`.trim();
  else if (weeks != null && weeks < 12) longTerm = `Nog ${weeks} weken tot je halve. ${short ? "Korte herhalingen bouwen snelheid en loopeconomie, maar een halve wordt gelopen op uithoudingsvermogen. " : ""}Maak van elke tweede harde training een drempeltraining: 3 × 8 min${thresholdText} met 2 min herstel.`;
  else longTerm = `${short ? "Korte, snelle herhalingen bouwen snelheid en loopeconomie: een goed fundament voor een snellere halve, maar geen hoofdzaak. " : ""}Wissel ze af met een drempeltraining: 3 × 8 min${thresholdText} met 2 min herstel. Houd het bij één harde training per week naast je lange duurloop.`;

  return {
    headline: `${n} × ${work} snel, ${rest} herstel`,
    meaning, keep, improve,
    tone: hotStart || fading || fullRecovery || fastRecovery || uneven ? "warning" : "good",
    plan: { setup, why, longTerm },
  };
}
