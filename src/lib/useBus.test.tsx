// src/lib/useBus.test.tsx
import { describe, it, expect, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useBusEvent, useBus } from "./useBus";
import { emit, clearBus } from "./bus";

afterEach(() => clearBus());

describe("useBus", () => {
  it("delivers events to a mounted component", () => {
    const seen: unknown[] = [];
    renderHook(() => useBusEvent("ui:navigate", (p) => seen.push(p)));
    act(() => emit("ui:navigate", { to: "/x" }));
    expect(seen).toEqual([{ to: "/x" }]);
  });

  it("unsubscribes on unmount", () => {
    const seen: unknown[] = [];
    const { unmount } = renderHook(() =>
      useBusEvent("window:created", (p) => seen.push(p)),
    );
    act(() => emit("window:created"));
    unmount();
    act(() => emit("window:created"));
    expect(seen).toHaveLength(1);
  });

  it("always invokes the latest handler without re-subscribing", () => {
    const seen: string[] = [];
    let n = 0;
    const { rerender } = renderHook(() => useBusEvent("window:created", () => seen.push(`v${n}`)));
    act(() => emit("window:created"));
    n = 1;
    rerender();
    act(() => emit("window:created"));
    expect(seen).toEqual(["v0", "v1"]);
  });

  it("useBus exposes the bus API", () => {
    const { result } = renderHook(() => useBus());
    expect(typeof result.current.emit).toBe("function");
    expect(typeof result.current.on).toBe("function");
    expect(typeof result.current.off).toBe("function");
    expect(typeof result.current.once).toBe("function");
  });
});
