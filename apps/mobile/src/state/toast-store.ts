import { create } from "zustand";

/**
 * Toasts (DESIGN.md §14 "Toasts"): one short confirmation after an action
 * that changed the world, shown by the host in the root layout. One at a
 * time; a new one replaces the old.
 */

export interface Toast {
  id: number;
  title: string;
  body?: string;
}

interface ToastState {
  toast: Toast | null;
  show: (title: string, body?: string) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToastStore = create<ToastState>((set) => ({
  toast: null,
  show: (title, body) => set({ toast: { id: nextId++, title, body } }),
  dismiss: (id) => set((s) => (s.toast?.id === id ? { toast: null } : {})),
}));

/** Show a toast from anywhere, including outside React. */
export function showToast(title: string, body?: string): void {
  useToastStore.getState().show(title, body);
}
