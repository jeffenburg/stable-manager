import type { Rng } from "../rng";
import type { Estimate, Horse, PerceivedAttributes, ScalarAttributeKey } from "../schema";

/**
 * What a yard learns from watching its horse race (DESIGN.md §8 "Outputs":
 * a race is the best work morning). Each observed attribute is a noisy
 * reading of the truth; the yard's estimate moves toward it by the usual
 * precision-weighted step and its band narrows. This is one of the two
 * places the sim reads a true attribute to update a perceived one (the other
 * is generation); nothing here is shown to the player except through the
 * perceived block it returns.
 */

export const LEARN = {
  /** Observation σ on the 1–100 scale for what a race shows plainly. */
  obsSd: 8,
  /** Attributes a race shows less clearly. */
  obsSdSoft: 11,
  /** Stamina is only tested from about seven furlongs; below that the reading is vaguer. */
  staminaTestedFrom: 7,
  /** Observation σ for the optimal trip, in furlongs, and the going preference, in index points. */
  tripObsSd: 2,
  goingObsSd: 1.2,
  surfaceObsSd: 0.15,
  /** A band never narrows below this. */
  floorSd: 2,
  floorTripSd: 0.4,
  floorGoingSd: 0.4,
  floorSurfaceSd: 0.05,
  /** A change in the mean below this is not worth a note. */
  noteThreshold: 3,
} as const;

export interface RaceObservation {
  distance_f: number;
  going: number;
  surface: "turf" | "aw" | "dirt";
  /**
   * The observation's spread × this (1 by default): under 1 when a rider good with green
   * horses educates a debutant and the yard learns more from the run (DESIGN.md §8; 5 Dec 2026).
   */
  obsScale?: number;
  /** The assistant's blind spot on speed and stamina, in points (brief 6.8 part B). */
  bias?: { speed: number; stamina: number };
}

export interface PerceptionChange {
  key: string;
  from: number;
  to: number;
}

export interface Learned {
  perceived: PerceivedAttributes;
  changes: PerceptionChange[];
}

/** Precision-weighted update of one estimate from a noisy reading of `truth`. */
export function updateEstimate(
  e: Estimate,
  truth: number,
  obsSd: number,
  rng: Rng,
  floorSd: number,
  min: number,
  max: number,
): Estimate {
  return updateWithReading(e, truth + rng.normal(0, obsSd), obsSd, floorSd, min, max);
}

/** The same update from a reading already taken (the spring report needs the reading itself). */
export function updateWithReading(
  e: Estimate,
  reading: number,
  obsSd: number,
  floorSd: number,
  min: number,
  max: number,
): Estimate {
  const k = e.sd ** 2 / (e.sd ** 2 + obsSd ** 2);
  const mean = Math.min(max, Math.max(min, e.mean + k * (reading - e.mean)));
  // A band already narrower than the floor is left where it is.
  const sd = Math.max(Math.min(floorSd, e.sd), Math.sqrt(1 / (1 / e.sd ** 2 + 1 / obsSd ** 2)));
  return { mean: round2(mean), sd: round2(sd) };
}

export function learnFromRace(horse: Horse, obs: RaceObservation, rng: Rng): Learned {
  const t = horse.true_attributes;
  const p = horse.perceived_attributes;
  const changes: PerceptionChange[] = [];
  const next: PerceivedAttributes = { ...p, surface_pref: { ...p.surface_pref } };

  const scalar = (
    key: ScalarAttributeKey,
    obsSd: number,
    min = 1,
    max = 100,
    floor: number = LEARN.floorSd,
  ) => {
    const before = p[key];
    const lean = key === "speed" || key === "stamina" ? (obs.bias?.[key] ?? 0) : 0;
    const after = updateEstimate(
      before,
      t[key] + lean,
      obsSd * (obs.obsScale ?? 1),
      rng.fork(key),
      floor,
      min,
      max,
    );
    next[key] = after;
    if (Math.abs(after.mean - before.mean) >= LEARN.noteThreshold) {
      changes.push({ key, from: before.mean, to: after.mean });
    }
  };

  const staminaSd = obs.distance_f >= LEARN.staminaTestedFrom ? LEARN.obsSd : LEARN.obsSdSoft * 1.5;
  scalar("speed", LEARN.obsSd);
  scalar("stamina", staminaSd);
  scalar("acceleration", LEARN.obsSd);
  scalar("cruising", LEARN.obsSd);
  scalar("gate", LEARN.obsSd);
  scalar("courage", LEARN.obsSdSoft);
  scalar("temperament", LEARN.obsSdSoft);
  scalar("balance", LEARN.obsSdSoft);
  scalar("trip_tolerance", LEARN.obsSdSoft * 1.5);
  scalar("going_tolerance", LEARN.obsSdSoft * 1.5);
  scalar("optimal_trip", LEARN.tripObsSd, 4, 24, LEARN.floorTripSd);
  scalar("going_pref", LEARN.goingObsSd, 1, 7, LEARN.floorGoingSd);

  const surfaceBefore = p.surface_pref[obs.surface];
  const surfaceAfter = updateEstimate(
    surfaceBefore,
    t.surface_pref[obs.surface],
    LEARN.surfaceObsSd,
    rng.fork(`surface:${obs.surface}`),
    LEARN.floorSurfaceSd,
    0,
    1,
  );
  next.surface_pref[obs.surface] = surfaceAfter;
  if (Math.abs(surfaceAfter.mean - surfaceBefore.mean) >= 0.1) {
    changes.push({
      key: `surface_${obs.surface}`,
      from: surfaceBefore.mean,
      to: surfaceAfter.mean,
    });
  }

  return { perceived: next, changes };
}

/**
 * How much a race took out of a horse, in the fatigue it added (7 Dec 2026, the user: "that's a
 * lot of 'hard races'"). Measured over a season's runs (seed 42 to March, 37,790 runs): the
 * median adds 29, the 85th percentile 36, the 95th 40, the 10th 24. Before, 30 and up was "a hard
 * race", 43% of all runs, and under 30 "hardly blew", the rest: only the ends are worth a word.
 */
export const EFFORT = {
  plenty: 40,
  hard: 36,
  easy: 24,
} as const;

/** The effort in words, or null for an ordinary race. */
export function effortWords(fatigueAdded: number, object: string): string | null {
  return fatigueAdded >= EFFORT.plenty
    ? `took plenty out of ${object}`
    : fatigueAdded >= EFFORT.hard
      ? "a hard race"
      : fatigueAdded < EFFORT.easy
        ? "hardly blew"
        : null;
}

/**
 * The yard's post-race note in plain words: the one or two biggest shifts in belief, and how
 * much the race took out of the horse when it was out of the ordinary. Null when nothing moved
 * and the race was an ordinary one.
 */
export function raceNote(
  horse: Horse,
  changes: readonly PerceptionChange[],
  fatigueAdded: number,
): string | null {
  const she = horse.sex === "filly" || horse.sex === "mare";
  const subject = she ? "She" : "He";
  const object = she ? "her" : "him";
  const parts: string[] = [];
  const biggest = [...changes]
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))
    .slice(0, 2);
  for (const c of biggest) {
    const up = c.to > c.from;
    switch (c.key) {
      case "speed":
        parts.push(up ? `more toe than we thought` : `not as quick as we hoped`);
        break;
      case "stamina":
        parts.push(
          up ? `${subject.toLowerCase()} stays better than we thought` : `stamina looked thin`,
        );
        break;
      case "acceleration":
        parts.push(up ? `a proper turn of foot` : `${subject.toLowerCase()} needs winding up`);
        break;
      case "cruising":
        parts.push(up ? `travelled better than expected` : `never travelled`);
        break;
      case "gate":
        parts.push(up ? `broke well` : `slow into stride`);
        break;
      case "courage":
        parts.push(up ? `battled when it mattered` : `found less than we hoped when challenged`);
        break;
      case "temperament":
        parts.push(
          up ? `took it all in ${she ? "her" : "his"} stride` : `got worked up beforehand`,
        );
        break;
      case "optimal_trip":
        parts.push(up ? `wants further` : `wants a shorter trip`);
        break;
      case "going_pref":
        parts.push(up ? `wants softer ground than this` : `wants quicker ground than this`);
        break;
      case "surface_aw":
      case "surface_turf":
      case "surface_dirt":
        parts.push(up ? `handled the surface` : `did not handle the surface`);
        break;
      default:
        break;
    }
  }
  const effort = effortWords(fatigueAdded, object);
  if (parts.length === 0 && (effort === null || effort === "hardly blew")) return null;
  const text = [...parts, ...(effort ? [effort] : [])].join("; ");
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}
