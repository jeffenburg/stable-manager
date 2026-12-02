import { addDays, choosePlayerStable, generateWorld, type World } from "@stable/sim";
import { create } from "zustand";

/**
 * The world in memory. One generated World, the seed it came from, the
 * player's stable, and how long generation took on this device.
 *
 * Generation is synchronous CPU work on the JS thread; `loadWorld` defers it
 * by a tick so the loading state can paint first. There is no persistence yet:
 * the world is regenerated from the seed on every cold start, which is exactly
 * what determinism buys us until saves exist.
 */

export type WorldStatus = "idle" | "loading" | "ready" | "error";

export interface WorldState {
  status: WorldStatus;
  world: World | null;
  seed: string;
  playerStableId: string | null;
  /** Milliseconds generateWorld took on this device, for the last load. */
  generationMs: number | null;
  error: string | null;
  loadWorld: (seed: string) => void;
  /** Continue: advance current_date by one day. No other effects yet. */
  advanceDay: () => void;
}

export const useWorldStore = create<WorldState>((set, get) => ({
  status: "idle",
  world: null,
  seed: "",
  playerStableId: null,
  generationMs: null,
  error: null,

  loadWorld: (seed) => {
    const trimmed = seed.trim();
    if (!trimmed || get().status === "loading") return;
    set({ status: "loading", error: null });
    setTimeout(() => {
      try {
        const t0 = performance.now();
        const world = generateWorld(trimmed);
        const player = choosePlayerStable(world);
        const generationMs = Math.round(performance.now() - t0);
        console.log(
          `[world] generated seed "${trimmed}" in ${generationMs} ms; player stable ${player.id}`,
        );
        set({ status: "ready", world, seed: trimmed, playerStableId: player.id, generationMs });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        console.error(`[world] generation failed: ${message}`);
        set({ status: "error", error: message });
      }
    }, 0);
  },

  advanceDay: () => {
    const { world } = get();
    if (!world) return;
    set({ world: { ...world, current_date: addDays(world.current_date, 1) } });
  },
}));

/** The player's stable, or null until the world is ready. */
export function selectPlayerStable(s: WorldState) {
  return s.world?.stables.find((st) => st.id === s.playerStableId) ?? null;
}

/** The player's horses in world order (sorted by id). */
export function selectPlayerHorses(s: WorldState) {
  return s.world?.horses.filter((h) => h.stable_id === s.playerStableId) ?? [];
}
