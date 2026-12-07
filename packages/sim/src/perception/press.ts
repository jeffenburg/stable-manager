import { abilityFromRating } from "../generate/ability";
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
  /**
   * Sale price in pounds that reads as an average horse (an unraced two-year-old rated 70 on
   * value, £15,000 × 1.3), and the lb per doubling, the value scale's own (4 Dec 2026).
   */
  averagePrice: 19_500,
  lbPerDoubling: 10,
} as const;

/**
 * The press estimate. With `shape` (the default) the paper also reads the horse's make-up from
 * its form-book comments and its calendar (`readShape`, 7 Dec 2026); the betting market prices
 * on the level alone (`shape: false`), as it did before, so odds are unchanged.
 */
export function pressEstimate(
  horse: Horse,
  runs: readonly Run[],
  options: { shape?: boolean } = {},
): PerceivedAttributes {
  const mine = runs
    .filter((r) => r.horse_id === horse.id)
    .sort((a, b) => a.date.localeCompare(b.date));
  const shape = options.shape !== false;
  if (mine.length > 0) {
    const level = formEstimate(horse, mine);
    return shape ? readShape(level, mine) : level;
  }
  // A horse with an official rating and runs behind it from before the record begins
  // (generated history): the paper reads it from the rating (3 Dec 2026).
  const record = horse.state.handicap_marks.find((m) => m.code === "flat");
  const level =
    record?.mark != null && record.runs_count > 0
      ? markEstimate(horse, record.mark, record.runs_count)
      : unracedEstimate(horse);
  return shape ? unknownMakeUp(level) : level;
}

/** The make-up the paper cannot see without a record: wide, so it shows as unknown. */
function unknownMakeUp(p: PerceivedAttributes): PerceivedAttributes {
  const wide = (e: Estimate): Estimate => ({ mean: e.mean, sd: Math.max(e.sd, PRESS.unracedSd) });
  return { ...p, gate: wide(p.gate), courage: wide(p.courage) };
}

/**
 * From the official rating alone, with the trips and ground the horse is known to have run
 * over (public knowledge, read here from the horse's own trip and going figures at the
 * paper's width): the level from the rating, confidence by how many runs stand behind it.
 */
function markEstimate(horse: Horse, mark: number, runsCount: number): PerceivedAttributes {
  const n = Math.max(1, runsCount);
  const sd = Math.max(PRESS.floorSd, PRESS.firstRunSd - PRESS.perRunSd * (n - 1));
  const level = clamp(abilityFromRating(mark), 10, 95);
  const trip = horse.perceived_attributes.optimal_trip.mean;
  const shortTilt = clamp((8 - trip) * 2, -8, 8);
  const at = (v: number): Estimate => ({ mean: round2(clamp(v, 1, 100)), sd: round2(sd) });
  const wide = { mean: 50, sd: 15 };
  return {
    quirks: [],
    speed: at(level + shortTilt),
    stamina: at(level - shortTilt),
    acceleration: at(level),
    cruising: at(level),
    gate: { mean: 50, sd: round2(Math.max(PRESS.floorSd, 15 - n)) },
    balance: wide,
    temperament: wide,
    courage: at(level),
    soundness: wide,
    constitution: wide,
    trainability: wide,
    optimal_trip: { mean: round2(trip), sd: round2(Math.max(0.8, 2.5 - 0.4 * n)) },
    trip_tolerance: wide,
    going_pref: {
      mean: round2(horse.perceived_attributes.going_pref.mean),
      sd: round2(Math.max(0.7, 1.8 - 0.3 * n)),
    },
    going_tolerance: wide,
    handedness_pref: { mean: 0, sd: 0.5 },
    potential: at(level + 3),
    surface_pref: {
      turf: { mean: 0.7, sd: 0.25 },
      aw: { mean: 0.5, sd: 0.25 },
      dirt: { mean: 0.3, sd: 0.25 },
    },
    development_curve: { early: 0.34, normal: 0.33, late: 0.33 },
  };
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
    quirks: [],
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
  const level = clamp(abilityFromRating(mark ?? formMark), 10, 95);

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
    quirks: [],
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

/**
 * What the form book shows of a horse's make-up (7 Dec 2026, the user: on the market "I can't
 * tell any differences between them"). Before, the paper copied one level into every running
 * attribute and wrote 50 for the rest, so every horse for sale looked the same. Now, from the
 * public record only:
 * - **cruising against acceleration** from where it races: up with the pace ("made all", "led",
 *   "prominent") against held up and finishing ("ran on", "stayed on");
 * - **stamina** a little up for staying on, down for weakening or fading (on top of the trip tilt);
 * - **stalls** from early pace and slow starts;
 * - **temperament** from pulling hard and from how erratic its form is;
 * - **soundness** from long absences in a season, **constitution** from quick turnarounds.
 * Courage, balance and anything with too little record stay wide (unknown). The running tilts
 * are balanced (cruising up as much as acceleration down), so the level is unchanged.
 */
export const SHAPE = {
  /** Fewest runs before the paper reads anything of the make-up. */
  minRuns: 2,
  /** Points of cruising (and minus acceleration) for a horse that always races up with the pace. */
  styleTilt: 8,
  /** Points of stamina for always staying on (and minus for always weakening). */
  finishTilt: 6,
  /** Stalls: points per share of runs from the front, and off per share slowly away. */
  gateFront: 20,
  gateSlow: 45,
  /** Temperament: points off per share of runs pulling hard, and per lb of form scatter over 6. */
  tempPulled: 40,
  tempScatter: 1.5,
  tempFrom: 4,
  /** Soundness: a gap of this many days between runs inside a season reads as a setback. */
  absenceDays: 90,
  absencePoints: 12,
  soundFrom: 5,
  /** Constitution: points per share of runs within a fortnight of the last. */
  quickDays: 14,
  quickPoints: 30,
  /** Widths: what a read of make-up starts at, and how far each run narrows it. */
  firstSd: 9,
  perRunSd: 0.6,
  floorSd: 5,
} as const;

function readShape(base: PerceivedAttributes, runs: readonly Run[]): PerceivedAttributes {
  const n = runs.length;
  if (n < SHAPE.minRuns) return base;
  const has = (r: Run, ...words: string[]) => words.some((w) => r.phrase.includes(w));
  const share = (f: (r: Run) => boolean) => runs.filter(f).length / n;
  const front = share((r) => has(r, "made all", "led", "prominent"));
  const back = share((r) => has(r, "held up", "ran on", "stayed on"));
  const stays = share((r) => has(r, "stayed on", "kept on strongly", "ran on"));
  const tires = share((r) => has(r, "weakened", "faded"));
  const slow = share((r) => has(r, "slowly away"));
  const pulled = share((r) => has(r, "pulled hard"));
  const sd = round2(Math.max(SHAPE.floorSd, SHAPE.firstSd - SHAPE.perRunSd * (n - SHAPE.minRuns)));
  const tilt = clamp((front - back) * SHAPE.styleTilt, -SHAPE.styleTilt, SHAPE.styleTilt);
  const staying = clamp((stays - tires) * SHAPE.finishTilt, -SHAPE.finishTilt, SHAPE.finishTilt);
  const shifted = (e: Estimate, by: number): Estimate => ({
    mean: round2(clamp(e.mean + by, 1, 100)),
    sd: e.sd,
  });
  const read = (mean: number): Estimate => ({ mean: round2(clamp(mean, 1, 100)), sd });
  const out: PerceivedAttributes = {
    ...unknownMakeUp(base),
    cruising: shifted(base.cruising, tilt),
    acceleration: shifted(base.acceleration, -tilt),
    stamina: shifted(base.stamina, staying),
    speed: shifted(base.speed, -staying),
    gate: read(50 + SHAPE.gateFront * (front - 0.3) - SHAPE.gateSlow * slow),
  };
  if (n >= SHAPE.tempFrom) {
    const marks = runs.map(impliedMark);
    const mean = marks.reduce((a, b) => a + b, 0) / n;
    const scatter = Math.sqrt(marks.reduce((a, b) => a + (b - mean) ** 2, 0) / n);
    out.temperament = read(
      60 - SHAPE.tempPulled * pulled - SHAPE.tempScatter * Math.max(0, scatter - 6),
    );
  }
  if (n >= SHAPE.soundFrom) {
    let absences = 0;
    let quick = 0;
    for (let i = 1; i < n; i++) {
      const prev = runs[i - 1];
      const run = runs[i];
      if (!prev || !run) continue;
      const days = (Date.parse(run.date) - Date.parse(prev.date)) / 86_400_000;
      // A winter off is the calendar, not a setback: only gaps within one year count.
      if (days > SHAPE.absenceDays && prev.date.slice(0, 4) === run.date.slice(0, 4)) absences++;
      if (days <= SHAPE.quickDays) quick++;
    }
    out.soundness = read(60 - SHAPE.absencePoints * absences);
    out.constitution = read(45 + (SHAPE.quickPoints * quick) / (n - 1));
  }
  return out;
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
