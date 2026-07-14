import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ModuleCard } from "@/components/modules/ModuleCard";
import type { ModuleInfo } from "@/bindings/internal";

function makeModule(over: Partial<ModuleInfo> = {}): ModuleInfo {
  return {
    id: "crm",
    name: "CRM",
    version: "0.1.0",
    classification: "app",
    status: "registered",
    capabilities: ["db_write", "emit"],
    signed: false,
    ...over,
  };
}

describe("ModuleCard", () => {
  it("renders name, version and status", () => {
    render(<ModuleCard module={makeModule()} onChoose={() => {}} onRestart={() => {}} onStop={() => {}} />);
    expect(screen.getByText("CRM")).toBeInTheDocument();
    expect(screen.getByText(/crm · v0\.1\.0/)).toBeInTheDocument();
    expect(screen.getByText("App")).toBeInTheDocument();
  });

  it("shows a 'signed' badge when the manifest is signed", () => {
    render(
      <ModuleCard module={makeModule({ signed: true })} onChoose={() => {}} onRestart={() => {}} onStop={() => {}} />,
    );
    expect(screen.getByText("signed")).toBeInTheDocument();
  });

  it("shows an 'unsigned' badge when not signed", () => {
    render(<ModuleCard module={makeModule({ signed: false })} onChoose={() => {}} onRestart={() => {}} onStop={() => {}} />);
    expect(screen.getByText("unsigned")).toBeInTheDocument();
  });

  it("renders one chip per declared capability", () => {
    render(
      <ModuleCard module={makeModule({ capabilities: ["db_write", "emit", "schema_provision"] })} onChoose={() => {}} onRestart={() => {}} onStop={() => {}} />,
    );
    expect(screen.getByText("db_write")).toBeInTheDocument();
    expect(screen.getByText("emit")).toBeInTheDocument();
    expect(screen.getByText("schema_provision")).toBeInTheDocument();
  });

  it("renders a 'Choose' button for inactive, non-failed modules", () => {
    const onChoose = vi.fn();
    render(<ModuleCard module={makeModule()} onChoose={onChoose} onRestart={() => {}} onStop={() => {}} />);
    expect(screen.getByText("Choose")).toBeInTheDocument();
  });

  it("labels a quarantined (failed) module and disables Choose", () => {
    render(
      <ModuleCard module={makeModule({ status: "failed" })} onChoose={() => {}} onRestart={() => {}} onStop={() => {}} />,
    );
    expect(screen.getByText("quarantined")).toBeInTheDocument();
    const btn = screen.getByText("Choose").closest("button");
    expect(btn).toBeDisabled();
  });

  it("shows tier lock when gated", () => {
    render(
      <ModuleCard module={makeModule({ id: "ai" })} tier="pro" onChoose={() => {}} onRestart={() => {}} onStop={() => {}} />,
    );
    expect(screen.getByText("pro")).toBeInTheDocument();
  });
});
