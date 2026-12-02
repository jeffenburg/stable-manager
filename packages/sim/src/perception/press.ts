import type { Estimate, Horse, PerceivedAttributes, Run } from "../schema";

/**
 * The press estimate (DESIGN.md §5 "Public estimates"): what the racing paper,
 * the market and every other yard can say about a horse from its public
 * record alone. Built from form lines, the mark and, for an unraced horse,
 * pedigree text and sale price only, at near-maximum width. A pure function
 * of public fields: it never reads true or perceived attributes.
 */

export const PRESS = {
  /** Width of every estimate for an unraced horse (the yard starts at ±15). */
  unracedSd: 18,
  /** Width after one run, and how much each run narrows it, down to the floor. */
  firstRunSd: 14,
  perRunSd: 1.5,
  floorSd: 6,
  /** Par marks by class for a horse that wins; a length costs 12/distance lb. */
  classPar: { 1: 105, 2: 92, 3: 82, 4: 72, 5: 62, 6: 52, 7: 46 } as Record<number, number>,
  patternPar: { group1: 118, group2: 112, group3: 108, listed: 104 } as Record<string, number>,
  /** Sale price in pounds that reads as an average horse, and the lb per doubling. */
  averagePrice: 12_000,
  lbPerDoubling: 7,
} as const;

export function pressEstimate(horse: Horse, runs: readonly Run[]): PerceivedAttributes {
  const mine = runs
    .filter((r) => r.horse_id === horse.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  return mine.length === 0 ? unracedEstimate(horse) : formEstimate(horse, mine);
}

/** Pedigree text and price only: a level with a wide band, nothing about trip or ground. */
function unracedEstimate(horse: Horse): PerceivedAttributes {
  const h = hash(`${horse.sire_text}|${horse.dam_text}`);
  const priceLb = PRESS.lbPerDoubling * Math.log2(Math.max(1000, horse.value) / PRESS.averagePrice);
  const level = clamp(50 + priceLb, 20, 85);
  const sd = PRESS.unracedSd;
  const tilt = (i: number) => ((h >> (i * 3)) % 7) - 3; // −3..3 per attribute from the pedigree text
  const at = (i: number): Estimate => ({ mean: round2(clamp(level + tilt(i), 1, 100)), sd });
  return {
    speed: at(0),
    stamina: at(1),
    acceleration: at(2),
    cruising: at(3),
    gate: { mean: 50, sd },
    balance: { mean: 50, sd },
    temperament: { mean: 50, sd },
    courage: { mean: 50, sd },
    soundness: { mean: 50, sd },
    constitution: { mean: 50, sd },
    trainability: { mean: 50, sd },
    optimal_trip: { mean: 8 + tilt(4) * 0.5, sd: 2.5 },
    trip_tolerance: { mean: 50, sd },
    going_pref: { mean: 4, sd: 1.6 },
    going_tolerance: { mean: 50, sd },
    handedness_pref: { mean: 0, sd: 0.5 },
    potential: at(5),
    surface_pref: {
      turf: { mean: 0.7, sd: 0.25 },
      aw: { mean: 0.5, sd: 0.25 },
      dirt: { mean: 0.3, sd: 0.25 },
    },
    development_curve: { early: 0.34, normal: 0.33, late: 0.33 },
  };
}

/** From form: the level from the best runs, trip and going from where the horse ran well. */
function formEstimate(horse: Horse, runs: readonly Run[]): PerceivedAttributes {
  const n = runs.length;
  const sd = Math.max(PRESS.floorSd, PRESS.firstRunSd - PRESS.perRunSd * (n - 1));
  const implied = runs.map((r) => ({ run: r, lb: impliedMark(r) })).sort((a, b) => b.lb - a.lb);
  const best = implied.slice(0, 2);
  const mark = horse.state.handicap_marks.find((m) => m.code === "flat")?.mark ?? null;
  const formMark = best.reduce((s, b) => s + b.lb, 0) / best.length;
  // Ability from the mark (mark ≈ 0.9 × ability + 25) or from the best form.
  const level = clamp(((mark ?? formMark) - 25) / 0.9, 10, 95);

  // Trip: where it ran best, weighted by performance; going likewise.
  let wSum = 0;
  let trip = 0;
  let going = 0;
  for (const { run, lb } of implied) {
    const w = Math.exp((lb - formMark) / 8);
    wSum += w;
    trip += w * run.distance_f;
    going += w * run.going;
  }
  trip /= wSum;
  going /= wSum;
  const shortTilt = clamp((8 - trip) * 2, -8, 8);

  const at = (v: number): Estimate => ({ mean: round2(clamp(v, 1, 100)), sd: round2(sd) });
  const surfaces = { turf: 0, aw: 0, dirt: 0 } as Record<"turf" | "aw" | "dirt", number>;
  const surfaceBest = { turf: 0, aw: 0, dirt: 0 } as Record<"turf" | "aw" | "dirt", number>;
  for (const { run, lb } of implied) {
    const key = run.surface;
    surfaces[key] += 1;
    surfaceBest[key] = Math.max(surfaceBest[key], lb);
  }
  const surfaceEstimate = (key: "turf" | "aw" | "dirt", prior: number): Estimate =>
    surfaces[key] === 0
      ? { mean: prior, sd: 0.25 }
      : {
          mean: round2(clamp(0.5 + (surfaceBest[key] - formMark) / 20 + 0.25, 0, 1)),
          sd: round2(Math.max(0.08, 0.25 - 0.04 * surfaces[key])),
        };

  return {
    speed: at(level + shortTilt),
    stamina: at(level - shortTilt),
    acceleration: at(level),
    cruising: at(level),
    gate: { mean: 50, sd: round2(Math.max(PRESS.floorSd, 15 - n)) },
    balance: { mean: 50, sd: 15 },
    temperament: { mean: 50, sd: 15 },
    courage: at(level),
    soundness: { mean: 50, sd: 15 },
    constitution: { mean: 50, sd: 15 },
    trainability: { mean: 50, sd: 15 },
    optimal_trip: { mean: round2(trip), sd: round2(Math.max(0.8, 2.5 - 0.4 * n)) },
    trip_tolerance: { mean: 50, sd: 15 },
    going_pref: { mean: round2(going), sd: round2(Math.max(0.7, 1.8 - 0.3 * n)) },
    going_tolerance: { mean: 50, sd: 15 },
    handedness_pref: { mean: 0, sd: 0.5 },
    potential: at(level + 3),
    surface_pref: {
      turf: surfaceEstimate("turf", 0.7),
      aw: surfaceEstimate("aw", 0.5),
      dirt: surfaceEstimate("dirt", 0.3),
    },
    development_curve: { early: 0.34, normal: 0.33, late: 0.33 },
  };
}

/** The mark a run reads as: the race's par for a winner, less a length's worth per length beaten. */
export function impliedMark(run: Run): number {
  const par = run.pattern_level
    ? (PRESS.patternPar[run.pattern_level] ?? 100)
    : (PRESS.classPar[run.class] ?? 60);
  return par - (run.lengths_behind * 12) / run.distance_f;
}

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
