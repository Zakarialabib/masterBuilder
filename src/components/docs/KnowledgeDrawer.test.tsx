import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { KnowledgeDrawer } from "@/components/docs/KnowledgeDrawer";

vi.mock("@/bindings/internal", () => ({
  ipc: {
    docsList: vi.fn(),
    docsRead: vi.fn(),
  },
}));

import { ipc } from "@/bindings/internal";

describe("KnowledgeDrawer", () => {
  beforeEach(() => {
    vi.mocked(ipc.docsList).mockResolvedValue(["PLAN.md", "DECISIONS.md"]);
    vi.mocked(ipc.docsRead).mockResolvedValue("# PLAN\n\nRoadmap.");
  });

  const renderDrawer = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <KnowledgeDrawer open onClose={() => {}} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

  it("lists docs and reads one on click", async () => {
    renderDrawer();
    expect(await screen.findByText("PLAN.md")).toBeInTheDocument();
    expect(screen.getByText("DECISIONS.md")).toBeInTheDocument();

    fireEvent.click(screen.getByText("PLAN.md"));
    await waitFor(() => expect(ipc.docsRead).toHaveBeenCalledWith("PLAN.md"));
  });

  it("filters by query", async () => {
    renderDrawer();
    await screen.findByText("PLAN.md");
    fireEvent.change(screen.getByPlaceholderText(/Search docs/i), {
      target: { value: "dec" },
    });
    expect(screen.queryByText("PLAN.md")).toBeNull();
    expect(screen.getByText("DECISIONS.md")).toBeInTheDocument();
  });
});
