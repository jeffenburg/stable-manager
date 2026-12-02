import type { Stable, World } from "../schema";
import { compareIds } from "../schema/ordering";

/**
 * Which generated stable the player takes over: the smallest yard that still
 * has at least `minHorses` horses, ties broken by id so the choice is
 * deterministic for a given world. DESIGN.md §2 starts the player with three
 * moderate horses in a rented yard, and the smallest viable AI yard is the
 * closest thing a generated world has to that.
 */
export function choosePlayerStable(world: World, minHorses = 3): Stable {
  const counts = new Map<string, number>();
  for (const h of world.horses) {
    if (h.stable_id) counts.set(h.stable_id, (counts.get(h.stable_id) ?? 0) + 1);
  }
  let best: Stable | undefined;
  let bestCount = Number.POSITIVE_INFINITY;
  for (const s of world.stables) {
    const n = counts.get(s.id) ?? 0;
    if (n < minHorses) continue;
    if (n < bestCount || (n === bestCount && best && compareIds(s.id, best.id) < 0)) {
      best = s;
      bestCount = n;
    }
  }
  if (!best) throw new Error(`No stable has at least ${minHorses} horses`);
  return best;
}
