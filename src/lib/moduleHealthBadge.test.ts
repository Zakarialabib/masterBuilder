import { describe, it, expect } from "vitest";
import { statusToBadge } from "@/lib/moduleHealthBadge";

describe("statusToBadge", () => {
  it("maps healthy to a green dot with no message in the title", () => {
    const b = statusToBadge({ status: "healthy" });
    expect(b.dotClass).toBe("bg-emerald-500");
    expect(b.label).toBe("healthy");
    expect(b.title).toBe("Health: healthy");
  });

  it("maps degraded to amber and includes the message", () => {
    const b = statusToBadge({ status: "degraded", message: "slow heartbeat" });
    expect(b.dotClass).toBe("bg-amber-500");
    expect(b.pillClass).toContain("amber");
    expect(b.title).toContain("slow heartbeat");
  });

  it("maps unhealthy to red and includes the message", () => {
    const b = statusToBadge({ status: "unhealthy", message: "sidecar crashed" });
    expect(b.dotClass).toBe("bg-rose-500");
    expect(b.label).toBe("unhealthy");
    expect(b.title).toContain("sidecar crashed");
  });
});
