import {
  choosePlayerStable,
  generateWorld,
  enterHorse as simEnterHorse,
  tickDay,
  type World,
} from "@stable/sim";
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
  /**
   * Continue: the day tick. Advances current_date by one day and runs the entries
   * that close and the declarations that fall due (sim tick/day.ts). No training,
   * money beyond entry fees or AI races yet.
   */
  advanceDay: () => void;
  /** Enter one of the player's horses in a race; the sim checks eligibility and the fee. */
  enterHorse: (horseId: string, raceId: string) => { ok: true } | { ok: false; reason: string };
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
        const generated = generateWorld(trimmed);
        const player = choosePlayerStable(generated);
        // The sim reads player_stable_id so AI stables never enter the player's horses.
        const world: World = { ...generated, player_stable_id: player.id };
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
    set({ world: tickDay(world).world });
  },

  enterHorse: (horseId, raceId) => {
    const { world } = get();
    if (!world) return { ok: false, reason: "no world" };
    const result = simEnterHorse(world, horseId, raceId);
    if (!result.ok) return result;
    set({ world: result.world });
    return { ok: true };
  },
}));
