import { create } from "zustand";

/** Player preferences. In memory for now; persisted with saves later. */
export interface PrefsState {
  /** Show the numeric band (mean ± sd) beside perceived attributes (DESIGN.md §5, §19). */
  showRanges: boolean;
  setShowRanges: (value: boolean) => void;
  /** Experiment (DESIGN.md §8): an energy bar under each runner in the running order. */
  showEnergy: boolean;
  setShowEnergy: (value: boolean) => void;
  /** The procedural runner sprites in the race view (DESIGN.md §8 "Third pass"); off shows the discs. */
  showSprites: boolean;
  setShowSprites: (value: boolean) => void;
}

export const usePrefsStore = create<PrefsState>((set) => ({
  showRanges: true,
  setShowRanges: (showRanges) => set({ showRanges }),
  showEnergy: true,
  setShowEnergy: (showEnergy) => set({ showEnergy }),
  showSprites: true,
  setShowSprites: (showSprites) => set({ showSprites }),
}));
