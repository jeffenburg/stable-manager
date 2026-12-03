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
  /** Horses left in the yard before the start choice (DESIGN.md §14 "How you start") fills it. */
  horses: 0,
  boxes: 12,
  /** The yard taken over still has to have been a going concern. */
  minYardHorses: 2,
  /** The staff a new yard keeps: the head lad (the "one lad" of §2) and the vet and farrier on retainers. */
  staff: ["head_lad", "vet", "farrier"] as const,
  /** The player's starting overdraft limit (DESIGN.md §10 "The bank"). */
  overdraft: 10_000,
} as const;

/**
 * Take over a generated stable as the player: the smallest viable yard, cut
 * down to `horses` horses (none by default: the start choice fills the yard;
 * the cheapest stay when some are kept), the rest moved to the next-smallest
 * AI yard so the world keeps its horses, the box count set, and
 * `player_stable_id` filled in.
 */
export function startPlayerStable(world: World, horses: number = PLAYER_START.horses): World {
  const player = choosePlayerStable(world, Math.max(horses, PLAYER_START.minYardHorses));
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

  // The staff beyond the start crew go with the horses; one of each kept role stays.
  const kept = new Set<string>();
  const staying = new Set<string>();
  for (const p of world.people) {
    if (p.role !== "staff" || p.stable_id !== player.id) continue;
    const role = p.attributes.staff_role;
    if ((PLAYER_START.staff as readonly string[]).includes(role) && !kept.has(role)) {
      kept.add(role);
      staying.add(p.id);
    }
  }
  return {
    ...world,
    player_stable_id: player.id,
    stables: world.stables.map((s) =>
      s.id === player.id
        ? { ...s, box_count: PLAYER_START.boxes, overdraft_limit: PLAYER_START.overdraft }
        : s,
    ),
    people: world.people.map((p) =>
      p.role === "staff" && p.stable_id === player.id && !staying.has(p.id)
        ? { ...p, stable_id: takerId }
        : p,
    ),
    horses: world.horses.map((h) =>
      h.stable_id === player.id && !keep.has(h.id) && surplus.some((x) => x.id === h.id)
        ? { ...h, stable_id: takerId }
        : h,
    ),
  };
}
