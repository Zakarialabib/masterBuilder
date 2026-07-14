import type { ReactNode } from "react";
import { render, type RenderResult } from "@testing-library/react";
import { ThemeProvider } from "@/components/theme/ThemeProvider";

/**
 * Test render that wraps the tree in the app's {@link ThemeProvider} so
 * consumers of `useTheme()` (Modal, ConfirmDialog, …) render without throwing.
 * i18n is initialized globally in `setup.ts`, so translations resolve too.
 */
export function renderWithProviders(ui: ReactNode): RenderResult {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}
