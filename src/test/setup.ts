import "@testing-library/jest-dom";
import { initI18n } from "@/lib/i18n";

// Node >= 22 ships an experimental global `localStorage` that, without the
// `--localstorage-file` flag, is a dead object (no getItem/setItem/clear).
// It shadows jsdom's working implementation inside the vitest worker, which
// broke ThemeProvider.test.tsx (`localStorage.clear is not a function`).
// Replace it with a spec-compliant in-memory Storage when it's broken.
if (typeof globalThis.localStorage?.clear !== "function") {
  const makeStorage = (): Storage => {
    let store = new Map<string, string>();
    return {
      get length() {
        return store.size;
      },
      clear: () => {
        store = new Map();
      },
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => {
        store.delete(k);
      },
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
    } as Storage;
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: makeStorage(),
    configurable: true,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    value: makeStorage(),
    configurable: true,
  });
}


// Make the default i18next instance available app-wide so any component using
// `useTranslation()` (CommandPalette, AppShell, Dashboard, …) resolves keys in
// tests without an explicit provider. English base locale mirrors UI strings.
initI18n();
