import { markFromAbility, overallAbility } from "../generate/ability";
import { pointEstimate } from "../perception/estimate";
import type { Course, GoingIndex, Horse, Race } from "../schema";
import { effectiveRating, goingFactor, surfaceFamily, tripFactor } from "./rating";

/**
 * How well a race suits a horse, in the eyes of the stable that holds it. This
 * is the race finder's scoring (DESIGN.md §7) and the AI stables' placing
 * logic (§12): the engine's own arithmetic fed with the stable's *perceived*
 * attributes, so a yard that misjudges a horse places it badly. Nothing here
 * reads the hidden layer.
 */

export interface RaceFit {
  /** Furlongs between the race and the horse's believed best trip. */
  trip_gap_f: number;
  /** Effective rating in lb if the horse is what the stable thinks it is. */
  rating: number;
  /** The mark the stable believes the horse is worth. */
  perceived_mark: number;
  trip: number;
  going: number;
  surface: number;
  /** Trip, going and surface all acceptable: the race is one the stable would consider. */
  suits: boolean;
}

export const FIT = {
  minTrip: 0.85,
  minGoing: 0.8,
  /** Low: most turf horses try the all-weather at some point, and the rating already charges for it. */
  minSurface: 0.35,
  /** AI stables enter pattern and conditions races only within this of the standard. */
  standardWindowLb: 10,
  /** An AI yard does not run a horse this far above an ordinary race's standard (3 Dec 2026). */
  overqualifiedLb: 8,
  /** An AI yard keeps a horse within this many furlongs of its best trip (one more when fields are thin). */
  maxTripGapF: 2,
} as const;

/** The handicap mark the stable believes the horse is worth, from perceived means. */
export function perceivedMark(horse: Horse): number {
  return markFromAbility(overallAbility(pointEstimate(horse.perceived_attributes)));
}

export function raceFit(
  horse: Horse,
  race: Race,
  course: Course,
  going: GoingIndex,
  weight_lb: number,
): RaceFit {
  // Perceived point estimate in the rating's input shape: the stable's belief, not the truth.
  const believed = pointEstimate(horse.perceived_attributes);
  const trip = tripFactor(race.distance_f, believed.optimal_trip, believed.trip_tolerance);
  const goingF = goingFactor(going, believed.going_pref, believed.going_tolerance);
  const surface = believed.surface_pref[surfaceFamily(course)];
  const rating = effectiveRating(
    { true_attributes: believed, state: horse.state, weight_lb },
    course,
    going,
    race.distance_f,
    0,
  ).rating;
  return {
    rating,
    perceived_mark: markFromAbility(overallAbility(believed)),
    trip_gap_f: Math.abs(race.distance_f - believed.optimal_trip),
    trip,
    going: goingF,
    surface,
    suits: trip >= FIT.minTrip && goingF >= FIT.minGoing && surface >= FIT.minSurface,
  };
}

/**
 * The quantile of the world's marks that a race of this type is pitched at:
 * a Group 1 is for the top one per cent, a Listed race the top ten, a
 * conditions race by class. Null for races without a standard (handicaps are
 * banded, maidens and novices are for finding out).
 */
export function standardQuantile(race: Race): number | null {
  switch (race.pattern_level) {
    case "group1":
      return 0.99;
    case "group2":
      return 0.97;
    case "group3":
      return 0.94;
    case "listed":
      return 0.9;
    default:
      break;
  }
  if (race.race_type === "conditions") {
    if (race.class <= 2) return 0.85;
    if (race.class === 3) return 0.75;
    if (race.class === 4) return 0.6;
    return 0.5;
  }
  return null;
}

/** The mark at the race's quantile of `sortedMarks` (ascending), or null. */
export function raceStandard(race: Race, sortedMarks: readonly number[]): number | null {
  const q = standardQuantile(race);
  if (q === null || sortedMarks.length === 0) return null;
  const idx = Math.min(sortedMarks.length - 1, Math.floor(q * sortedMarks.length));
  return sortedMarks[idx] ?? null;
}
