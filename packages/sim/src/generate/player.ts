import type { Stable, World } from "../schema";
import { compareIds } from "../schema/ordering";

/**
 * Which generated stable the player takes over: the smallest yard that still
 * has at least `minHorses` horses, ties broken by id so the choice is
 * deterministic for a given world. DESIGN.md §2 starts the player with two
 * moderate horses in a rented yard; `startPlayerStable` cuts the chosen yard
 * down to that.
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

export const PLAYER_START = {
  /** Horses the player begins with (DESIGN.md §2, §10): a super-small yard. */
  horses: 2,
  boxes: 12,
} as const;

/**
 * Take over a generated stable as the player: the smallest viable yard, cut
 * down to `horses` horses (the cheapest stay, as a new trainer's string
 * would), the rest moved to the next-smallest AI yard so the world keeps its
 * horses, the box count set, and `player_stable_id` filled in.
 */
export function startPlayerStable(world: World, horses = PLAYER_START.horses): World {
  const player = choosePlayerStable(world, horses);
  const mine = world.horses
    .filter((h) => h.stable_id === player.id)
    .sort((a, b) => a.value - b.value || compareIds(a.id, b.id));
  const keep = new Set(mine.slice(0, horses).map((h) => h.id));
  const surplus = mine.slice(horses);

  // The next-smallest yard takes the surplus; ties by id, never the player's.
  const counts = new Map<string, number>();
  for (const h of world.horses) {
    if (h.stable_id) counts.set(h.stable_id, (counts.get(h.stable_id) ?? 0) + 1);
  }
  const taker = [...world.stables]
    .filter((s) => s.id !== player.id)
    .sort((a, b) => (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0) || compareIds(a.id, b.id))[0];
  const takerId = taker?.id ?? null;

  return {
    ...world,
    player_stable_id: player.id,
    stables: world.stables.map((s) =>
      s.id === player.id ? { ...s, box_count: PLAYER_START.boxes } : s,
    ),
    horses: world.horses.map((h) =>
      h.stable_id === player.id && !keep.has(h.id) && surplus.some((x) => x.id === h.id)
        ? { ...h, stable_id: takerId }
        : h,
    ),
  };
}
