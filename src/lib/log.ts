import { ipc } from "@/bindings/internal";

// Forward frontend console errors into the Rust ring buffer so they show up
// in the Logs dev page.
export function initLogSink() {
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    originalError(...args);
    try {
      ipc.logEvent("ERROR", "web", args.map(String).join(" "));
    } catch {
      /* ignore */
    }
  };
}
