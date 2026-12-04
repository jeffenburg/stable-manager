import { ratingFromAbility } from "../generate/ability";
import type { Course, GoingIndex, RunnerSetup, SurfaceFamily } from "../schema";

/**
 * What the rating needs from a runner. The engine passes the RunnerSetup with the
 * horse's true attributes; the AI stables and the race finder pass a point
 * estimate built from perceived attributes (perception/estimate.ts), so the same
 * arithmetic serves both without either seeing the other's numbers.
 */
export type RatingInput = Pick<RunnerSetup, "true_attributes" | "state" | "weight_lb">;

/**
 * Step 1 of the engine (DESIGN.md §8, §20): a runner's effective rating for
 * this race, in lb on the handicap scale. Every factor is listed so the
 * harness can print why a horse ran to the number it did.
 */

export const RATING = {
  /** Freshness below this costs pounds: one per `freshnessPerLb` points (DESIGN.md §5, 3 Dec 2026). */
  freshnessFrom: 50,
  freshnessPerLb: 5,
  /** Asymmetry: stepping up in trip costs more than dropping back (§20). */
  tripUpFactor: 1.3,
  /**
   * Floors on the trip and going curves. The curves are steep enough to spread a
   * handicap over 30 lb; a floor caps the penalty (0.85 ≈ 8 lb on a 60 horse) so
   * a field the handicapper has equalised stays within ~15 lb (TUNING.md).
   */
  tripFloor: 0.85,
  goingFloor: 0.85,
  /** f_surface = 1 − surfacePenalty × (1 − pref): a 0.3 preference costs ~6 lb on a 60 horse. */
  surfacePenalty: 0.15,
  /** ±1% ability for a full handedness preference on a matching course. */
  handednessScale: 0.01,
  /** Balance against tightness: 0.4% ability per tightness point per 40 balance points. */
  tightnessBalanceScale: 0.004,
  /** Base weight that counts as zero (8 st 12 lb); a lb carried over it costs a lb. */
  weightBase: 124,
  /** σ_day = dayTermBase + (100 − temperament) × dayTermPerPoint lb (§20: 1.5 … ~9.8). */
  dayTermBase: 1.5,
  dayTermPerPoint: 1 / 12,
} as const;

export interface RatingBreakdown {
  /** Overall ability at the race trip, 1–100, after trip/going/surface/track factors. */
  ability: number;
  f_trip: number;
  f_going: number;
  f_surface: number;
  f_track: number;
  base_lb: number;
  fitness_lb: number;
  fatigue_lb: number;
  freshness_lb: number;
  weight_lb: number;
  form_lb: number;
  day_lb: number;
  /** The number the engine races on. */
  rating: number;
  /** σ of the day term, so callers can show how reliable the horse is. */
  day_sd: number;
}

export function tripFactor(
  distance_f: number,
  optimal_trip: number,
  trip_tolerance: number,
): number {
  const sigma = 1 + 0.06 * trip_tolerance;
  let delta = distance_f - optimal_trip;
  if (delta > 0) delta *= RATING.tripUpFactor;
  return Math.exp(-(delta * delta) / (2 * sigma * sigma));
}

export function goingFactor(
  going: GoingIndex,
  going_pref: number,
  going_tolerance: number,
): number {
  const sigma = 0.6 + 0.03 * going_tolerance;
  const delta = going - going_pref;
  return Math.exp(-(delta * delta) / (2 * sigma * sigma));
}

export function surfaceFamily(course: Course): SurfaceFamily {
  if (course.surface === "turf") return "turf";
  if (course.surface === "dirt") return "dirt";
  return "aw";
}

/** Ability blend at a trip: weight shifts from speed to stamina as the distance lengthens. */
export function abilityAtTrip(a: RunnerSetup["true_attributes"], distance_f: number): number {
  const shift = Math.max(-0.1, Math.min(0.15, (distance_f - 8) * 0.02));
  return (
    (0.3 - shift) * a.speed +
    (0.25 + shift) * a.stamina +
    0.15 * a.acceleration +
    0.15 * a.cruising +
    0.08 * a.courage +
    0.04 * a.gate +
    0.03 * a.balance
  );
}

/**
 * Effective rating in lb. `dayTerm` is a standard normal draw supplied by the
 * caller (from the race seed), so this function stays pure.
 */
export function effectiveRating(
  runner: RatingInput,
  course: Course,
  going: GoingIndex,
  distance_f: number,
  dayTerm: number,
): RatingBreakdown {
  const a = runner.true_attributes;
  const f_trip = Math.max(
    RATING.tripFloor,
    tripFactor(distance_f, a.optimal_trip, a.trip_tolerance),
  );
  const f_going = Math.max(RATING.goingFloor, goingFactor(going, a.going_pref, a.going_tolerance));
  const pref = a.surface_pref[surfaceFamily(course)];
  const f_surface = 1 - RATING.surfacePenalty * (1 - pref);
  const dir = course.handedness === "right" ? 1 : course.handedness === "left" ? -1 : 0;
  const f_track =
    1 +
    RATING.handednessScale * a.handedness_pref * dir -
    RATING.tightnessBalanceScale * (course.tightness - 1) * ((60 - a.balance) / 40);

  const ability = abilityAtTrip(a, distance_f) * f_trip * f_going * f_surface * f_track;
  // The ratings scale (DESIGN.md §7), shared with the handicapper so handicaps are fair.
  const base_lb = ratingFromAbility(ability);
  const s = runner.state;
  const fitness_lb = (s.fitness - 100) / 6;
  const fatigue_lb = -Math.max(0, (s.fatigue - 40) / 5);
  const freshness_lb = -Math.max(0, (RATING.freshnessFrom - s.freshness) / RATING.freshnessPerLb);
  const weight_lb = -(runner.weight_lb - RATING.weightBase);
  const form_lb = s.form_cycle;
  const day_sd = RATING.dayTermBase + (100 - a.temperament) * RATING.dayTermPerPoint;
  const day_lb = dayTerm * day_sd;

  return {
    ability,
    f_trip,
    f_going,
    f_surface,
    f_track,
    base_lb,
    fitness_lb,
    fatigue_lb,
    freshness_lb,
    weight_lb,
    form_lb,
    day_lb,
    day_sd,
    rating: base_lb + fitness_lb + fatigue_lb + freshness_lb + weight_lb + form_lb + day_lb,
  };
}
