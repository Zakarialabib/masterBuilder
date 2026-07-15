// src/lib/bus.test.ts
import { describe, it, expect, afterEach } from "vitest";
import { on, once, off, emit, clearBus } from "./bus";

afterEach(() => clearBus());

describe("bus", () => {
  it("delivers a payload to subscribers", () => {
    const seen: unknown[] = [];
    on("ui:navigate", (p) => seen.push(p));
    emit("ui:navigate", { to: "/home" });
    expect(seen).toEqual([{ to: "/home" }]);
  });

  it("supports multiple subscribers", () => {
    let a = 0;
    let b = 0;
    on("window:created", () => a++);
    on("window:created", () => b++);
    emit("window:created");
    expect(a).toBe(1);
    expect(b).toBe(1);
  });

  it("once() fires only a single time", () => {
    let count = 0;
    once("window:created", () => count++);
    emit("window:created");
    emit("window:created");
    expect(count).toBe(1);
  });

  it("off() removes a subscriber", () => {
    let count = 0;
    const handler = () => count++;
    const unsub = on("window:created", handler);
    emit("window:created");
    unsub();
    emit("window:created");
    expect(count).toBe(1);
  });

  it("throws when emitting an undeclared event", () => {
    expect(() => emit("totally:made-up")).toThrow(/Unknown event/);
  });

  it("throws when subscribing to an undeclared event", () => {
    expect(() => on("totally:made-up", () => {})).toThrow(/Unknown event/);
  });

  it("isolates listener failures from other subscribers", () => {
    const good: unknown[] = [];
    on("window:created", () => {
      throw new Error("boom");
    });
    on("window:created", (p) => good.push(p));
    expect(() => emit("window:created", 1)).not.toThrow();
    expect(good).toEqual([1]);
  });
});
