import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ModelBuilder } from "@/routes/ModelBuilder";

// Mock the model hooks so the test is deterministic and never touches IPC.
const ensureMutate = vi.fn();
const saveMutate = vi.fn();
vi.mock("@/hooks/useModels", () => ({
  useModels: () => ({ data: [], isLoading: false }),
  useSaveModel: () => ({ mutate: saveMutate, isPending: false }),
  useEnsureModelTable: () => ({ mutate: ensureMutate, isPending: false }),
  useDeleteModel: () => ({ mutate: vi.fn(), isPending: false }),
}));

function renderBuilder() {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ModelBuilder />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ModelBuilder", () => {
  beforeEach(() => {
    ensureMutate.mockClear();
    saveMutate.mockClear();
  });

  it("adds and removes field rows", () => {
    renderBuilder();
    expect(screen.getByPlaceholderText("name")).toBeInTheDocument(); // initial 1 field
    fireEvent.click(screen.getByText(/Add field/i));
    expect(screen.getAllByPlaceholderText("name").length).toBe(2);
    // remove one field-row via its trash button (Trash2 icon, no text)
    const trashButtons = screen
      .getAllByRole("button")
      .filter((b) => b.querySelector("svg") && b.textContent?.trim() === "");
    fireEvent.click(trashButtons[0]);
    expect(screen.getAllByPlaceholderText("name").length).toBe(1);
  });

  it("calls ensure.mutate with the model id on Build table", () => {
    renderBuilder();
    fireEvent.change(screen.getByPlaceholderText(/model id/i), {
      target: { value: "invoice" },
    });
    fireEvent.click(screen.getByText(/Build table/i));
    expect(ensureMutate).toHaveBeenCalledWith({ id: "invoice" });
  });

  it("saves a model definition on Save", () => {
    renderBuilder();
    fireEvent.change(screen.getByPlaceholderText(/model id/i), {
      target: { value: "invoice" },
    });
    fireEvent.change(screen.getByPlaceholderText(/label \(e\.g\. Contact\)/i), {
      target: { value: "Invoice" },
    });
    fireEvent.click(screen.getByText(/Save definition/i));
    expect(saveMutate).toHaveBeenCalledWith(
      expect.objectContaining({ id: "invoice", label: "Invoice" }),
    );
  });
});
