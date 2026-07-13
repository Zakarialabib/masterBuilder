import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Session } from "@/bindings/internal";

interface SessionState {
  session: Session | null;
  setSession: (s: Session | null) => void;
  clear: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      session: null,
      setSession: (s) => set({ session: s }),
      clear: () => set({ session: null }),
    }),
    { name: "master-session" }
  )
);

interface UiState {
  dark: boolean;
  sidebarCollapsed: boolean;
  toggleDark: () => void;
  toggleSidebar: () => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      dark: true,
      sidebarCollapsed: false,
      toggleDark: () =>
        set((s) => {
          const dark = !s.dark;
          document.documentElement.classList.toggle("dark", dark);
          return { dark };
        }),
      toggleSidebar: () =>
        set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    { name: "master-ui" }
  )
);
