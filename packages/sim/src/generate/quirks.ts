import type { Rng } from "../rng";
import type { Quirk, TrueAttributes } from "../schema";
import { weightedPick } from "./util";

/**
 * A horse's quirks (DESIGN.md §7 "More instructions"; brief 6.8, 5 Dec 2026): none, one or two,
 * from its temperament, balance and trip. A hot horse is likelier to have them and to be keen;
 * a placid one to be lazy; a poorly balanced one to hang; sprinters to want to dominate;
 * stayers to need a pace and be slow to find their stride. Drawn on its own fork, so no other
 * draw of the horse's moves.
 */
export const QUIRKS = {
  /** The chance of any: this, plus the next × how far temperament sits below 60, over 60. */
  base: 0.35,
  hotExtra: 0.35,
  /** Given one, the chance of a second. */
  second: 0.3,
} as const;

export function drawQuirks(rng: Rng, t: Omit<TrueAttributes, "quirks">): Quirk[] {
  const hot = Math.max(0, (60 - t.temperament) / 60);
  if (rng.next() >= QUIRKS.base + QUIRKS.hotExtra * hot) return [];
  const sprinter = t.optimal_trip <= 7 ? 1 : 0;
  const stayer = t.optimal_trip >= 12 ? 1 : 0;
  const placid = Math.max(0, (t.temperament - 60) / 40);
  const wobbly = Math.max(0, (55 - t.balance) / 55);
  const weights: Array<readonly [Quirk, number]> = [
    ["keen", 10 + 20 * hot],
    ["idles", 8],
    ["hates_kickback", 7],
    ["needs_pace", 4 + 10 * stayer],
    ["dominates", 4 + 10 * sprinter],
    ["lazy", 4 + 14 * placid],
    ["hangs_left", 3 + 8 * wobbly],
    ["hangs_right", 3 + 8 * wobbly],
    ["slow_to_stride", 4 + 8 * stayer],
  ];
  const first = weightedPick(rng, weights);
  if (rng.next() >= QUIRKS.second) return [first];
  // A second, never the first again nor its opposite (a horse hangs one way).
  const rest = weights.filter(
    ([q]) =>
      q !== first &&
      !(first === "hangs_left" && q === "hangs_right") &&
      !(first === "hangs_right" && q === "hangs_left"),
  );
  return [first, weightedPick(rng, rest)].sort();
}
