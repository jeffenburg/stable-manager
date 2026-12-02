import type { Horse, Stable } from "@stable/sim";
import { useMemo } from "react";
import { useWorldStore } from "./world-store";

/**
 * Derived views of the world. Zustand selectors must return stable
 * references (a fresh array from `filter` re-renders forever), so anything
 * derived is memoised here on the world and player id.
 */

export function usePlayerStable(): Stable | null {
  const world = useWorldStore((s) => s.world);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  return useMemo(
    () => world?.stables.find((st) => st.id === playerStableId) ?? null,
    [world, playerStableId],
  );
}

/** The player's horses in world order (sorted by id). */
export function usePlayerHorses(): Horse[] {
  const world = useWorldStore((s) => s.world);
  const playerStableId = useWorldStore((s) => s.playerStableId);
  return useMemo(
    () => world?.horses.filter((h) => h.stable_id === playerStableId) ?? [],
    [world, playerStableId],
  );
}
