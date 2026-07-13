import { create } from "zustand";

export type NotifyKind = "info" | "success" | "error" | "progress";

export interface Notification {
  id: string;
  kind: NotifyKind;
  title: string;
  message?: string;
  /** 0..100 when kind === "progress" */
  progress?: number;
  /** auto-dismiss after ms (0 = sticky, e.g. progress bars) */
  timeout?: number;
}

interface NotifyState {
  items: Notification[];
  push: (n: Omit<Notification, "id">) => string;
  update: (id: string, patch: Partial<Notification>) => void;
  dismiss: (id: string) => void;
}

export const useNotify = create<NotifyState>((set, get) => ({
  items: [],
  push: (n) => {
    const id = `n${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const item: Notification = { timeout: 4000, ...n, id };
    set((s) => ({ items: [...s.items, item] }));
    if (item.timeout && item.timeout > 0) {
      setTimeout(() => get().dismiss(id), item.timeout);
    }
    return id;
  },
  update: (id, patch) =>
    set((s) => ({
      items: s.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    })),
  dismiss: (id) => set((s) => ({ items: s.items.filter((it) => it.id !== id) })),
}));

// Convenience helpers so every flow uses the same shape.
export const notify = {
  info: (title: string, message?: string) =>
    useNotify.getState().push({ kind: "info", title, message }),
  success: (title: string, message?: string) =>
    useNotify.getState().push({ kind: "success", title, message }),
  error: (title: string, message?: string) =>
    useNotify.getState().push({ kind: "error", title, message, timeout: 6000 }),
  /** start a progress toast; returns its id so you can update/dismiss it. */
  progress: (title: string, message?: string) =>
    useNotify.getState().push({ kind: "progress", title, message, progress: 0, timeout: 0 }),
};
