import type { ModuleHealth } from "@/bindings/internal";

/** Presentation descriptor for a module-health badge (pure, unit-testable). */
export interface HealthBadge {
  /** Tailwind class for the status dot. */
  dotClass: string;
  /** Tailwind classes for the pill container. */
  pillClass: string;
  /** Short label ("healthy" | "degraded" | "unhealthy"). */
  label: string;
  /** Tooltip/title text — includes the message for degraded/unhealthy. */
  title: string;
}

/// Map a `ModuleHealth` union value to badge presentation. Pure so it can be
/// unit-tested without rendering (see moduleHealthBadge.test.ts).
export function statusToBadge(h: ModuleHealth): HealthBadge {
  switch (h.status) {
    case "healthy":
      return {
        dotClass: "bg-emerald-500",
        pillClass: "bg-emerald-500/15 text-emerald-300",
        label: "healthy",
        title: "Health: healthy",
      };
    case "degraded":
      return {
        dotClass: "bg-amber-500",
        pillClass: "bg-amber-500/15 text-amber-300",
        label: "degraded",
        title: `Health: degraded — ${h.message}`,
      };
    case "unhealthy":
      return {
        dotClass: "bg-rose-500",
        pillClass: "bg-rose-500/15 text-rose-300",
        label: "unhealthy",
        title: `Health: unhealthy — ${h.message}`,
      };
  }
}
