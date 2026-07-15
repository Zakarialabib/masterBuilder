// src/lib/model.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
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

import { defineModel } from "./model";

const fields: FieldSchema[] = [
  { name: "title", label: "Title", type: "text", nullable: false },
  { name: "count", label: "Count", type: "number", nullable: true },
];

beforeEach(() => {
  vi.clearAllMocks();
  ipc.dbListTables.mockResolvedValue([]);
  ipc.dbInsert.mockResolvedValue(7);
  ipc.dbUpdate.mockResolvedValue(1);
  ipc.dbDelete.mockResolvedValue(1);
  ipc.dbSelect.mockResolvedValue({ columns: ["id", "title", "count"], rows: [] });
});

describe("defineModel", () => {
  it("creates the table on first write when missing", async () => {
    ipc.dbListTables.mockResolvedValue([]);
    const model = defineModel("notes", fields);
    await model.create({ title: "hi", count: 3 });
    expect(ipc.dbCreateTable).toHaveBeenCalledTimes(1);
    const req = ipc.dbCreateTable.mock.calls[0][0];
    expect(req.name).toBe("notes");
    expect(req.columns[0]).toMatchObject({ name: "id", primary_key: true });
    expect(req.columns.map((c: { name: string }) => c.name)).toContain("title");
  });

  it("does not recreate an existing table", async () => {
    ipc.dbListTables.mockResolvedValue(["notes"]);
    const model = defineModel("notes", fields);
    await model.create({ title: "hi" });
    expect(ipc.dbCreateTable).not.toHaveBeenCalled();
  });

  it("validates required fields before insert", async () => {
    const model = defineModel("notes", fields);
    await expect(model.create({ count: 3 })).rejects.toThrow(/Validation failed/);
    expect(ipc.dbInsert).not.toHaveBeenCalled();
  });

  it("coerces values and returns the inserted id", async () => {
    const model = defineModel("notes", fields);
    const id = await model.create({ title: "hello", count: "5" });
    expect(id).toBe(7);
    const values = ipc.dbInsert.mock.calls[0][1];
    expect(values).toEqual({ title: "hello", count: 5 });
  });

  it("updates and removes by id", async () => {
    const model = defineModel("notes", fields);
    await model.update(4, { title: "x" });
    expect(ipc.dbUpdate).toHaveBeenCalledWith("notes", 4, { title: "x" });
    await model.remove(4);
    expect(ipc.dbDelete).toHaveBeenCalledWith("notes", 4);
  });

  it("lists rows from the query result", async () => {
    ipc.dbSelect.mockResolvedValue({
      columns: ["id", "title"],
      rows: [{ id: 1, title: "a" }],
    });
    const model = defineModel("notes", fields);
    const rows = await model.list();
    expect(rows).toEqual([{ id: 1, title: "a" }]);
    expect(ipc.dbSelect).toHaveBeenCalledWith("notes", undefined, undefined);
  });
});
