// src/lib/useModel.test.tsx
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { FieldSchema } from "../components/data/validation";

const { ipc } = vi.hoisted(() => ({
  ipc: {
    dbListTables: vi.fn(),
    dbCreateTable: vi.fn(),
    dbInsert: vi.fn(),
    dbUpdate: vi.fn(),
    dbDelete: vi.fn(),
    dbSelect: vi.fn(),
  },
}));

vi.mock("@/bindings/internal", () => ({ ipc }));

import { useModel } from "./useModel";

const fields: FieldSchema[] = [
  { name: "title", label: "Title", type: "text", nullable: false },
];

beforeEach(() => {
  vi.clearAllMocks();
  ipc.dbListTables.mockResolvedValue(["notes"]);
  ipc.dbInsert.mockResolvedValue(1);
  ipc.dbUpdate.mockResolvedValue(1);
  ipc.dbDelete.mockResolvedValue(1);
  ipc.dbSelect.mockResolvedValue({ columns: ["id", "title"], rows: [{ id: 1, title: "a" }] });
});

describe("useModel", () => {
  it("loads rows on mount", async () => {
    const { result } = renderHook(() => useModel("notes", fields));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.rows).toEqual([{ id: 1, title: "a" }]);
    expect(ipc.dbSelect).toHaveBeenCalledWith("notes", undefined, undefined);
  });

  it("creates then refreshes", async () => {
    const { result } = renderHook(() => useModel("notes", fields));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.create({ title: "new" });
    });
    expect(ipc.dbInsert).toHaveBeenCalled();
    expect(ipc.dbSelect).toHaveBeenCalledTimes(2); // initial + after create
  });

  it("removes then refreshes", async () => {
    const { result } = renderHook(() => useModel("notes", fields));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.remove(1);
    });
    expect(ipc.dbDelete).toHaveBeenCalledWith("notes", 1);
  });

  it("captures load errors", async () => {
    ipc.dbSelect.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useModel("notes", fields));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe("boom");
  });
});
