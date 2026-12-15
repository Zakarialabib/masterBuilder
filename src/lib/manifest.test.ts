// src/lib/manifest.test.ts — Gate 4 (spec 11): additive plugin manifest fields.
// Old (pre-Gate-4) manifests and new manifests with architecture / events_io /
// protocol_version must BOTH validate against the zod schema.

import { describe, expect, it } from "vitest";
import { moduleManifestSchema } from "./manifest";

const oldManifest = {
  id: "legacy_notes",
  name: "Legacy Notes",
  classification: "app" as const,
  capabilities: ["db_read", "db_write"],
  mode: "embedded" as const,
};

describe("moduleManifestSchema — Gate 4 additive fields", () => {
  it("accepts an old manifest without any Gate 4 fields", () => {
    const r = moduleManifestSchema.safeParse(oldManifest);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.architecture).toBeUndefined();
      expect(r.data.events_io).toBeUndefined();
      expect(r.data.protocol_version).toBeUndefined();
    }
  });

  it("accepts a new manifest with all Gate 4 fields", () => {
    const r = moduleManifestSchema.safeParse({
      ...oldManifest,
      id: "modern_mod",
      architecture: "sidecar",
      events_io: { emits: ["modern.ready"], consumes: ["db.ready"] },
      protocol_version: 1,
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.architecture).toBe("sidecar");
      expect(r.data.events_io).toEqual({
        emits: ["modern.ready"],
        consumes: ["db.ready"],
      });
      expect(r.data.protocol_version).toBe(1);
    }
  });

  it("defaults events_io emits/consumes to empty arrays when omitted", () => {
    const r = moduleManifestSchema.safeParse({
      ...oldManifest,
      events_io: {},
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.events_io).toEqual({ emits: [], consumes: [] });
    }
  });

  it("rejects an unknown architecture value", () => {
    const r = moduleManifestSchema.safeParse({
      ...oldManifest,
      architecture: "mainframe",
    });
    expect(r.success).toBe(false);
  });

  it("rejects a non-positive protocol_version", () => {
    const r = moduleManifestSchema.safeParse({
      ...oldManifest,
      protocol_version: 0,
    });
    expect(r.success).toBe(false);
  });
});

describe("moduleManifestSchema — Loop 2 consolidation fields", () => {
  it("accepts a manifest without feature_flags/tool_types/suites", () => {
    const r = moduleManifestSchema.safeParse(oldManifest);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.feature_flags).toBeUndefined();
      expect(r.data.tool_types).toBeUndefined();
      expect(r.data.suites).toBeUndefined();
    }
  });

  it("accepts and round-trips the three Loop 2 fields", () => {
    const r = moduleManifestSchema.safeParse({
      ...oldManifest,
      id: "loop2_mod",
      feature_flags: ["beta_ui", "ai"],
      tool_types: ["exporter"],
      suites: ["business", "cross"],
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.feature_flags).toEqual(["beta_ui", "ai"]);
      expect(r.data.tool_types).toEqual(["exporter"]);
      expect(r.data.suites).toEqual(["business", "cross"]);
    }
  });

  it("rejects non-string entries in the Loop 2 array fields", () => {
    const r = moduleManifestSchema.safeParse({
      ...oldManifest,
      suites: [42],
    });
    expect(r.success).toBe(false);
  });
});
