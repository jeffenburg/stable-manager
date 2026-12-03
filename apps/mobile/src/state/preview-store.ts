import { create } from "zustand";
import type { PreviewRace } from "../lib/preview-race";

/** The race the dev screen opened for a look; the live screen reads its log from here. */
interface PreviewState {
  preview: PreviewRace | null;
  setPreview: (preview: PreviewRace | null) => void;
}

export const usePreviewStore = create<PreviewState>((set) => ({
  preview: null,
  setPreview: (preview) => set({ preview }),
}));
