import { create } from "zustand";

/**
 * What the player has already been shown this session, so a one-off moment is offered
 * once: the unsaddling after one of ours ran (DESIGN.md §14 "Live race"). In memory for
 * now; it joins the save with the other preferences later.
 */
export interface SeenState {
  unsaddled: Record<string, true>;
  markUnsaddled: (raceId: string) => void;
}

export const useSeenStore = create<SeenState>((set) => ({
  unsaddled: {},
  markUnsaddled: (raceId) => set((s) => ({ unsaddled: { ...s.unsaddled, [raceId]: true } })),
}));
