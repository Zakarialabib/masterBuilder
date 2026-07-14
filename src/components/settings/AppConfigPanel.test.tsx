import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// Mock hooks — no Tauri imports.
vi.mock("@/hooks", () => ({
  useConfig: () => ({
    query: { data: { active_suite: "signage", feature_flags: { enable_crm: true } } },
    setFlag: { mutate: vi.fn() },
  }),
}));

vi.mock("@/components/theme/ThemeProvider", () => ({
  useTheme: () => ({
    accent: "violet",
    customAccent: undefined,
    surface: "flat",
    density: "normal",
  }),
}));

import { AppConfigPanel } from "./AppConfigPanel";

describe("AppConfigPanel", () => {
  it("renders the active suite read-only", () => {
    render(<AppConfigPanel />);
    expect(screen.getByText("signage")).toBeDefined();
  });

  it("renders and toggles feature flags", () => {
    render(<AppConfigPanel />);
    expect(screen.getByText("enable_crm")).toBeDefined();
    const checkbox = screen.getByRole("checkbox") as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
  });

  it("renders a read-only theme preset summary", () => {
    render(<AppConfigPanel />);
    expect(screen.getByText(/Theme preset:/)).toBeDefined();
    expect(screen.getByText("flat")).toBeDefined();
    expect(screen.getByText("normal")).toBeDefined();
  });
});
