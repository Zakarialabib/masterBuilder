// src/lib/bus.ts
//
// A tiny, typed publish/subscribe event bus — the "broadcasting" half of the
// Laravel-inspired core. Every event must be declared in `MasterEventMap`
// (src/lib/events.ts); emitting or subscribing to an undeclared event throws,
// so the event catalogue stays the single source of truth (like Laravel's
// explicit event list). Framework-agnostic (no React) so it is unit-testable
// in plain Node.

import { isKnownEvent } from "./events";

export type BusHandler = (payload: unknown) => void;

const listeners = new Map<string, Set<BusHandler>>();

function assertKnown(event: string): void {
  if (!isKnownEvent(event)) {
    throw new Error(
      `Unknown event "${event}". Declare it in src/lib/events.ts (MasterEventMap) before emitting or subscribing.`,
    );
  }
}

/** Subscribe to an event. Returns an unsubscribe function. */
export function on(event: string, handler: BusHandler): () => void {
  assertKnown(event);
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  set.add(handler);
  return () => off(event, handler);
}

/** Subscribe to the next occurrence only. */
export function once(event: string, handler: BusHandler): () => void {
  const wrapped: BusHandler = (payload) => {
    off(event, wrapped);
    handler(payload);
  };
  return on(event, wrapped);
}

/** Remove a previously registered handler. */
export function off(event: string, handler: BusHandler): void {
  listeners.get(event)?.delete(handler);
}

/** Broadcast an event to all subscribers. Unknown events throw. */
export function emit(event: string, payload?: unknown): void {
  assertKnown(event);
  const set = listeners.get(event);
  if (!set || set.size === 0) return;
  for (const handler of [...set]) {
    try {
      handler(payload);
    } catch (err) {
      // A faulty listener must not break the others (or the emitter).
      console.error(`[bus] handler for "${event}" threw:`, err);
    }
  }
}

/** Test/teardown helper: drop all subscriptions. */
export function clearBus(): void {
  listeners.clear();
}
