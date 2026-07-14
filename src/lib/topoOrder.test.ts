import { describe, it, expect } from "vitest";
import { topoOrder } from "@/lib/topoOrder";

describe("topoOrder", () => {
  it("returns a permutation of all ids", () => {
    const m = [
      { id: "a" },
      { id: "b" },
      { id: "c" },
    ];
    expect(topoOrder(m).sort()).toEqual(["a", "b", "c"]);
  });

  it("orders dependencies before dependents", () => {
    const m = [
      { id: "app", depends_on: ["db", "auth"] },
      { id: "auth", depends_on: ["db"] },
      { id: "db" },
    ];
    const order = topoOrder(m);
    expect(order.indexOf("db")).toBeLessThan(order.indexOf("auth"));
    expect(order.indexOf("auth")).toBeLessThan(order.indexOf("app"));
  });

  it("ignores deps on missing modules", () => {
    const m = [
      { id: "app", depends_on: ["ghost"] },
      { id: "db" },
    ];
    expect(topoOrder(m).sort()).toEqual(["app", "db"]);
  });

  it("never throws on cycles; appends remaining in stable order", () => {
    const m = [
      { id: "a", depends_on: ["b"] },
      { id: "b", depends_on: ["a"] },
      { id: "c" },
    ];
    const order = topoOrder(m);
    expect(order.length).toBe(3);
    expect(new Set(order).size).toBe(3);
  });

  it("handles an empty list", () => {
    expect(topoOrder([])).toEqual([]);
  });
});
