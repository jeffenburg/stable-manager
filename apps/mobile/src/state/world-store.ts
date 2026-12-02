import {
  choosePlayerStable,
  type DayEvent,
  generateWorld,
  type InstructionPatch,
  markMessageRead,
  type Regime,
  enterHorse as simEnterHorse,
  setInstructions as simSetInstructions,
  setRegime as simSetRegime,
  startRace as simStartRace,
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
  /** The last tick's date and events, for the overlay's log. */
  lastTick: { date: string; events: DayEvent[] } | null;
  /** The day tick overlay is up. */
  tickOpen: boolean;
  /** The tick is running (the overlay shows before the work starts). */
  ticking: boolean;
  /** The last tick threw; shown in the overlay instead of freezing. */
  tickError: string | null;
  /**
   * Continue: the day tick. Advances current_date by one day, runs the entries that
   * close, the declarations that fall due and every race on the day's card, and
   * writes the results back (sim tick/day.ts). No training, money beyond entry fees
   * or handicapper yet.
   */
  advanceDay: () => void;
  closeTick: () => void;
  /** Enter one of the player's horses in a race; the sim checks eligibility and the fee. */
  enterHorse: (horseId: string, raceId: string) => { ok: true } | { ok: false; reason: string };
  /** Tactics, effort and position on one of our entries. */
  setInstructions: (entryId: string, patch: InstructionPatch) => void;
  /** Start a pending race now: the same result the tick would have produced. */
  startRace: (raceId: string) => { ok: boolean };
  /** Opening a message marks it read. */
  markRead: (messageId: string) => void;
  /** The training regime for one of our horses. */
  setRegime: (horseId: string, regime: Regime) => void;
}

export const useWorldStore = create<WorldState>((set, get) => ({
  status: "idle",
  world: null,
  seed: "",
  playerStableId: null,
  generationMs: null,
  error: null,
  lastTick: null,
  tickOpen: false,
  ticking: false,
  tickError: null,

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
    const { world, ticking } = get();
    if (!world || ticking) return;
    // Show the overlay first, then do the work a frame later so the screen is never blank.
    set({ tickOpen: true, ticking: true, tickError: null, lastTick: null });
    setTimeout(() => {
      const t0 = performance.now();
      try {
        const tick = tickDay(world);
        console.log(
          `[tick] ${tick.date}: ${tick.events.length} events in ${Math.round(performance.now() - t0)} ms`,
        );
        set({
          world: tick.world,
          lastTick: { date: tick.date, events: tick.events },
          ticking: false,
        });
      } catch (e) {
        const message = e instanceof Error ? (e.stack ?? e.message) : String(e);
        console.error(`[tick] failed: ${message}`);
        set({ ticking: false, tickError: message });
      }
    }, 16);
  },

  closeTick: () => set({ tickOpen: false, tickError: null }),

  setInstructions: (entryId, patch) => {
    const { world } = get();
    if (!world) return;
    set({ world: simSetInstructions(world, entryId, patch) });
  },

  setRegime: (horseId, regime) => {
    const { world } = get();
    if (!world) return;
    set({ world: simSetRegime(world, horseId, regime) });
  },

  markRead: (messageId) => {
    const { world } = get();
    if (!world) return;
    set({ world: markMessageRead(world, messageId) });
  },

  startRace: (raceId) => {
    const { world } = get();
    if (!world) return { ok: false };
    const result = simStartRace(world, raceId);
    if (!result) return { ok: false };
    set({ world: result.world });
    return { ok: true };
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
