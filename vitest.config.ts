import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Transform i18n deps in-test so named ESM exports (useTranslation, …)
    // resolve consistently regardless of import specifier. Without this, a
    // re-import via the `@/lib/i18n` alias can yield a second module instance
    // where `useTranslation` is undefined.
    deps: { inline: ["react-i18next", "i18next"] },
  },
});
