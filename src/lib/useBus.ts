// src/lib/useBus.ts
//
// React bindings for the typed event bus (src/lib/bus.ts). Lets components
// subscribe to MasterEventMap events for their lifetime, so the "broadcasting"
// core is usable from the UI without manual subscribe/unsubscribe bookkeeping.

import { useEffect, useRef } from "react";
import { emit, off, on, once, type BusHandler } from "./bus";

/**
 * Subscribe to `event` for the component's lifetime. The latest `handler` is
 * always invoked (via a ref), so passing an inline handler will not cause
 * re-subscriptions on every render.
 */
export function useBusEvent(event: string, handler: BusHandler): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const unsub = on(event, (payload) => ref.current(payload));
    return unsub;
  }, [event]);
}

/** Stable bus API for components that manage their own subscriptions. */
export function useBus() {
  return { on, once, off, emit };
}
