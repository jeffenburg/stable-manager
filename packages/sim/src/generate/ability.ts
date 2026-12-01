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

/** Flat handicap mark from ability: mark ≈ 0.9 × ability + 25 (DESIGN.md §20). */
export function markFromAbility(ability: number): number {
  return Math.round(0.9 * ability + 25);
}
