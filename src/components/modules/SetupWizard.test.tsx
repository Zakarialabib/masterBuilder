import { describe, it, expect, vi } from "vitest";
import { createElement, Fragment } from "react";

// framer-motion's AnimatePresence mode="wait" gating on exit animations never
// resolves in jsdom, so step transitions stall. Mock it to render children
// synchronously (no animation gating).
vi.mock("framer-motion", () => ({
  motion: new Proxy(
    {},
    {
      get: (_t, tag) => (props: any) => {
        const { children, ...rest } = props;
        return createElement(String(tag), rest, children);
      },
    },
  ),
  AnimatePresence: ({ children }: { children: React.ReactNode }) =>
    createElement(Fragment, null, children),
  useReducedMotion: () => false,
}));

import { render, screen, fireEvent } from "@testing-library/react";
import { SetupWizard } from "./SetupWizard";
import type { ModuleInfo, ConfigField } from "@/bindings/internal";

function makeModule(id: string, config_fields: ConfigField[]): ModuleInfo {
  return {
    id,
    name: id.charAt(0).toUpperCase() + id.slice(1),
    version: "1.0.0",
    classification: "optional",
    status: "registered",
    capabilities: [],
    signed: false,
    config_fields,
  };
}

const withFields = makeModule("mailer", [
  { key: "smtp_host", label: "SMTP Host", type: "string", required: true, hint: "host", default: "localhost" },
  { key: "port", label: "Port", type: "number", default: 587 },
  { key: "use_tls", label: "Use TLS", type: "boolean", default: true },
  { key: "token", label: "Token", type: "secret", secret: true },
]);
const withoutFields = makeModule("plain", []);

function renderAtConfigure(selectIds: string[] = ["mailer"]) {
  render(
    <SetupWizard
      modules={[withFields, withoutFields]}
      onClose={() => {}}
      onActivate={() => {}}
    />,
  );
  // 0 -> 1 (Suite) -> 2 (Modules)
  fireEvent.click(screen.getByText("Next"));
  fireEvent.click(screen.getByText("Next"));
  // Select exactly the ids we want for the Configure step (the ModulesStep
  // renders each module as a <button>; click the one whose text includes id).
  const rows = screen.getAllByRole("button");
  for (const id of selectIds) {
    const row = rows.find((b) => b.textContent?.includes(id));
    if (row) fireEvent.click(row);
  }
  // 2 -> 3 (Configure)
  fireEvent.click(screen.getByText("Next"));
}

describe("SetupWizard ConfigureStep", () => {
  it("renders read-only config fields for a module with config_fields", () => {
    renderAtConfigure();
    expect(screen.getByText("SMTP Host")).toBeInTheDocument();
    // The field renders a disabled, read-only input seeded with its default.
    const input = screen.getByDisplayValue("localhost") as HTMLInputElement;
    expect(input).toBeDisabled();
    expect(input).toHaveAttribute("readonly");
    // Type badge + required marker are present.
    expect(screen.getByText("required")).toBeInTheDocument();
    expect(screen.getAllByText("string").length).toBeGreaterThan(0);
  });

  it("does not show the obsolete 'config schema not yet exposed' note", () => {
    renderAtConfigure();
    expect(
      screen.queryByText(/config schema is not yet exposed/i),
    ).toBeNull();
  });

  it("shows 'No configurable options' for a module without config_fields", () => {
    renderAtConfigure(["plain"]);
    expect(screen.getByText("No configurable options.")).toBeInTheDocument();
  });

  it("shows a type badge and required marker", () => {
    renderAtConfigure();
    expect(screen.getByText("required")).toBeInTheDocument();
    // type badge 'string' for smtp_host
    expect(screen.getAllByText("string").length).toBeGreaterThan(0);
  });
});
