import type { TrueAttributes } from "../schema";
import { clamp } from "./util";

/**
 * Overall ability: the engine's expected performance at the horse's optimal
 * trip on its favourite going, on the 1–100 attribute scale (DESIGN.md §5
 * "overall rating"). Derived, never stored, never shown to the player.
 *
 * v0 is a trip-weighted blend of the performance attributes. Weight shifts
 * from speed to stamina as the optimal trip lengthens. Replaced by the race
 * engine's own calculation in Phase 1.
 */
export function overallAbility(a: TrueAttributes): number {
  const shift = clamp((a.optimal_trip - 8) * 0.02, -0.1, 0.15);
  const wSpeed = 0.3 - shift;
  const wStamina = 0.25 + shift;
  return (
    wSpeed * a.speed +
    wStamina * a.stamina +
    0.15 * a.acceleration +
    0.15 * a.cruising +
    0.08 * a.courage +
    0.04 * a.gate +
    0.03 * a.balance
  );
}

/**
 * The ratings scale (DESIGN.md §7 "Ratings scale"; retuned 4 Dec 2026). Ability (1–100) to
 * pounds on the handicap scale, the one scale the engine races on and the handicapper rates
 * on, so a handicap weighted from marks is fair. Below the median it is the old straight
 * line (0.9 lb a point, 70 at ability 50), so ordinary racing is unchanged; above, it curves
 * upward so ability 70 reads about 103 (Listed) and 78, about the best a world holds, reads 125 (a top Group 1 horse),
 * where the old line topped out near 97. Continuous in value and slope at the median.
 */
export const SCALE = {
  pivotAbility: 50,
  pivotRating: 70,
  slope: 0.9,
  /**
   * Pounds per point squared above the pivot, so ability 78 (about the best a generated world
   * holds) reads 125: (125 − 70 − 0.9 × 28) / 28². Ability 70 reads about 103.
   */
  curve: 29.8 / 784,
} as const;

/** The scale, unrounded: the engine's base pounds for an ability. */
export function ratingFromAbility(ability: number): number {
  const d = ability - SCALE.pivotAbility;
  return SCALE.pivotRating + SCALE.slope * d + (d > 0 ? SCALE.curve * d * d : 0);
}

/** The scale's inverse: the ability a rating stands for. */
export function abilityFromRating(rating: number): number {
  const r = rating - SCALE.pivotRating;
  if (r <= 0) return SCALE.pivotAbility + r / SCALE.slope;
  const c = SCALE.curve;
  return SCALE.pivotAbility + (-SCALE.slope + Math.sqrt(SCALE.slope ** 2 + 4 * c * r)) / (2 * c);
}

/** Flat handicap mark from ability, on the scale above (DESIGN.md §7, §20). */
export function markFromAbility(ability: number): number {
  return Math.round(ratingFromAbility(ability));
}
