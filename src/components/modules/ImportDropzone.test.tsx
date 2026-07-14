import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ImportDropzone } from "@/components/modules/ImportDropzone";

// Mock the IPC binding so we control success / failure deterministically
// and never touch Tauri. `vi.hoisted` keeps the mock fn referenceable inside
// the hoisted factory (Vitest hoists vi.mock factory bodies above imports).
const { dbImportFile } = vi.hoisted(() => ({ dbImportFile: vi.fn() }));
vi.mock("@/bindings/internal", () => ({
  ipc: { dbImportFile: (req: unknown) => dbImportFile(req) },
}));

function makeFile(name: string, text = "data"): File {
  const f = new File([text], name, { type: "text/plain" });
  // jsdom's File lacks the async accessors modern browsers provide.
  f.text = () => Promise.resolve(text);
  f.arrayBuffer = () => Promise.resolve(new TextEncoder().encode(text).buffer);
  return f;
}

describe("ImportDropzone", () => {
  beforeEach(() => {
    dbImportFile.mockReset();
    dbImportFile.mockResolvedValue({ statements: 3, tables: ["a", "b"] });
  });

  it("shows a staged preview after selecting a .sql file (preview → apply)", async () => {
    render(<ImportDropzone />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement | null;
    expect(input).toBeTruthy();

    // Simulate choosing a file via the hidden input.
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [makeFile("seed.sql")],
    });
    fireEvent.change(input as HTMLInputElement);

    // Preview card appears with detection + note, but NOT yet imported.
    expect(screen.getByText("seed.sql")).toBeInTheDocument();
    expect(screen.getByText(/Detected:/)).toBeInTheDocument();
    expect(screen.getByText(/Sql/)).toBeInTheDocument();
    expect(dbImportFile).not.toHaveBeenCalled();

    // Apply.
    fireEvent.click(screen.getByText("Import"));
    await waitFor(() => expect(dbImportFile).toHaveBeenCalledTimes(1));
    expect(dbImportFile).toHaveBeenCalledWith({ kind: "Sql", content: "data" });
  });

  it("rejects a non-supported extension", () => {
    render(<ImportDropzone onError={vi.fn()} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [makeFile("notes.txt")],
    });
    fireEvent.change(input);
    expect(dbImportFile).not.toHaveBeenCalled();
    // No staged preview shown.
    expect(screen.queryByText(/Detected:/)).toBeNull();
  });

  it("calls onImported on success and resets", async () => {
    const onImported = vi.fn();
    render(<ImportDropzone onImported={onImported} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [makeFile("data.json", '{"tables":{}}')],
    });
    fireEvent.change(input);
    fireEvent.click(screen.getByText("Import"));

    await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
    expect(onImported).toHaveBeenCalledWith({ statements: 3, tables: ["a", "b"] });
    // Staged preview is cleared after apply.
    await waitFor(() => expect(screen.queryByText("data.json")).toBeNull());
  });

  it("calls onError and shows the message on failure", async () => {
    dbImportFile.mockRejectedValueOnce(new Error("boom"));
    const onError = vi.fn();
    render(<ImportDropzone onError={onError} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [makeFile("bad.sql")],
    });
    fireEvent.change(input);
    fireEvent.click(screen.getByText("Import"));

    await waitFor(() => expect(onError).toHaveBeenCalledWith("Error: boom"));
    expect(screen.getByText("Error: boom")).toBeInTheDocument();
  });
});
