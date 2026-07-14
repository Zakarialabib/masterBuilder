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
  firstRun: boolean;
  devMode: boolean;
  toggleDark: () => void;
  toggleSidebar: () => void;
  dismissFirstRun: () => void;
  toggleDevMode: () => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      dark: true,
      sidebarCollapsed: false,
      firstRun: true,
      devMode: true,
      toggleDark: () =>
        set((s) => {
          const dark = !s.dark;
          document.documentElement.classList.toggle("dark", dark);
          return { dark };
        }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      dismissFirstRun: () => set({ firstRun: false }),
      toggleDevMode: () => set((s) => ({ devMode: !s.devMode })),
    }),
    { name: "master-ui" }
  )
);
