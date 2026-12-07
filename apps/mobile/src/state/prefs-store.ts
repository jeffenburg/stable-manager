import { create } from "zustand";

/** The race view's playback speed, as a multiple of real time. */
export type RaceSpeed = 1 | 2 | 4;

/** Player preferences, kept on the device across restarts (DESIGN.md §14). */
export interface PrefsState {
  /** Experiment (DESIGN.md §8): an energy bar under each runner in the running order. */
  showEnergy: boolean;
  setShowEnergy: (value: boolean) => void;
  /** The procedural runner sprites in the race view (DESIGN.md §8 "Third pass"); off shows the discs. */
  showSprites: boolean;
  setShowSprites: (value: boolean) => void;
  /** The speed the player last watched a race at; the next race starts there (3 Dec 2026). */
  raceSpeed: RaceSpeed;
  setRaceSpeed: (value: RaceSpeed) => void;
}

// The attribute ranges' switch went with the numbers (7 Dec 2026); a stored value is ignored.
type Saved = Pick<PrefsState, "showEnergy" | "showSprites" | "raceSpeed">;
const DEFAULTS: Saved = { showEnergy: true, showSprites: true, raceSpeed: 1 };
const KEY = "prefs";

/**
 * The device's key-value store from expo-sqlite, loaded lazily so the store module can be
 * imported where there is no native module (tests); there the preferences stay in memory.
 */
function storage(): {
  getItemSync(k: string): string | null;
  setItemSync(k: string, v: string): void;
} | null {
  try {
    // biome-ignore lint/suspicious/noExplicitAny: the module's shape is checked below
    const mod = require("expo-sqlite/kv-store") as any;
    const s = mod.Storage ?? mod.default;
    return s && typeof s.getItemSync === "function" ? s : null;
  } catch {
    return null;
  }
}

function load(): Saved {
  try {
    const raw = storage()?.getItemSync(KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Saved>;
    return {
      showEnergy: typeof parsed.showEnergy === "boolean" ? parsed.showEnergy : DEFAULTS.showEnergy,
      showSprites:
        typeof parsed.showSprites === "boolean" ? parsed.showSprites : DEFAULTS.showSprites,
      raceSpeed:
        parsed.raceSpeed === 1 || parsed.raceSpeed === 2 || parsed.raceSpeed === 4
          ? parsed.raceSpeed
          : DEFAULTS.raceSpeed,
    };
  } catch {
    return DEFAULTS;
  }
}

function save(state: PrefsState): void {
  try {
    const saved: Saved = {
      showEnergy: state.showEnergy,
      showSprites: state.showSprites,
      raceSpeed: state.raceSpeed,
    };
    storage()?.setItemSync(KEY, JSON.stringify(saved));
  } catch {
    // The preference stays for this session only.
  }
}

export const usePrefsStore = create<PrefsState>((set, get) => {
  const update = (patch: Partial<Saved>) => {
    set(patch);
    save(get());
  };
  return {
    ...DEFAULTS,
    setShowEnergy: (showEnergy) => update({ showEnergy }),
    setShowSprites: (showSprites) => update({ showSprites }),
    setRaceSpeed: (raceSpeed) => update({ raceSpeed }),
  };
});

// Hydrate after the modules have loaded rather than while they load (4 Dec 2026): the
// key-value store opens SQLite synchronously, and the app's first render must not wait on
// or fall over a native module that is still coming up. The defaults stand until then.
setTimeout(() => {
  try {
    usePrefsStore.setState(load());
  } catch {
    // The defaults stay.
  }
}, 0);
