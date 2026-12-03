import type { World } from "../schema";

/**
 * The training fee (DESIGN.md §10 "The Office tab"): set within the band the
 * yard's reputation allows. Cheap yards attract cheap owners; a fee above
 * what the yard is worth wears owners' goodwill a little every month, a fee
 * below it earns some back.
 */

export const FEE = {
  /** The jurisdiction's floor and ceiling per horse per day. */
  floor: 30,
  ceiling: 120,
  /** What a yard of this reputation is worth: the generator's own line. */
  typicalBase: 35,
  typicalPerReputation: 0.5,
  /** The band around typical the player may set. */
  below: 10,
  above: 20,
  /** Monthly relationship drift per £5 above or below typical. */
  driftAbovePer5: -1,
  driftBelowPer5: 0.5,
  step: 5,
} as const;

export interface FeeBand {
  min: number;
  max: number;
  typical: number;
}

export function feeBand(reputation: number): FeeBand {
  const typical = Math.round(FEE.typicalBase + reputation * FEE.typicalPerReputation);
  return {
    min: Math.max(FEE.floor, typical - FEE.below),
    max: Math.min(FEE.ceiling, typical + FEE.above),
    typical,
  };
}

/** The player's fee set, clamped to the band and to £5 steps. */
export function setFee(world: World, fee: number): World {
  const stable = world.stables.find((s) => s.id === world.player_stable_id);
  if (!stable) return world;
  const band = feeBand(stable.reputation);
  const stepped = Math.round(fee / FEE.step) * FEE.step;
  const clamped = Math.min(band.max, Math.max(band.min, stepped));
  if (clamped === stable.fee_per_day) return world;
  return {
    ...world,
    stables: world.stables.map((s) => (s.id === stable.id ? { ...s, fee_per_day: clamped } : s)),
  };
}

/** Monthly drift in an owner's relationship from where the fee sits against typical. */
export function feeDrift(fee: number, typical: number): number {
  const steps = (fee - typical) / FEE.step;
  if (steps > 0) return steps * FEE.driftAbovePer5;
  if (steps < 0) return -steps * FEE.driftBelowPer5;
  return 0;
}

/** One line on what the fee does to owners, for the Office. */
export function feeWords(fee: number, band: FeeBand): string {
  const diff = fee - band.typical;
  if (diff > 10)
    return `Well above what a yard of this standing usually charges (£${band.typical}). Owners' goodwill wears a little each month, and new owners look elsewhere.`;
  if (diff > 0)
    return `A touch above the going rate for this yard (£${band.typical}). Owners will stand it while the results come.`;
  if (diff === 0) return `The going rate for a yard of this standing. Owners expect it.`;
  if (diff >= -5)
    return `A little under the going rate (£${band.typical}). Owners warm to it; the margin is thinner.`;
  return `Cheap for the yard (£${band.typical} is usual). Cheap yards attract cheap owners, and goodwill builds slowly.`;
}
