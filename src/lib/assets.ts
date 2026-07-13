import { z } from "zod";
import { notify, useNotify } from "@/stores/notifications";

/// Mirrors `master-modules::assets` types. The bundle is plain JSON so it
/// round-trips between Master and a sibling consuming the same crate.
export const blockKindSchema = z.enum([
  "Heading",
  "Text",
  "Image",
  "Video",
  "Button",
  "Embed",
]);

export const blockSchema = z.object({
  id: z.string(),
  kind: z.union([blockKindSchema, z.string()]), // Custom(<x>) preserved as string
  props: z.record(z.string(), z.string()),
  children: z.array(z.string()).default([]),
});

export const templateSchema = z.object({
  id: z.string(),
  name: z.string(),
  tier: z.string().default("free"),
  blocks: z.array(blockSchema),
});

export const assetBundleSchema = z.object({
  format: z.number().int(),
  name: z.string(),
  templates: z.array(templateSchema),
  meta: z.record(z.string(), z.string()).default({}),
});

export type AssetBundle = z.infer<typeof assetBundleSchema>;
export type Template = z.infer<typeof templateSchema>;
export type Block = z.infer<typeof blockSchema>;

/// Serialise to a downloadable JSON string (validated).
export function exportBundle(bundle: AssetBundle): string {
  return JSON.stringify(bundle, null, 2);
}

/// Trigger a browser download of the bundle with progress + try/catch notify.
export function downloadBundle(bundle: AssetBundle, filename = "master-asset.json") {
  const id = notify.progress("Exporting asset", filename);
  const n = useNotify.getState();
  try {
    const json = exportBundle(bundle);
    n.update(id, { message: "Writing file…", progress: 70 });
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    n.update(id, { progress: 100 });
    notify.success("Asset exported", filename);
  } catch (e) {
    notify.error("Export failed", String(e instanceof Error ? e.message : e));
  } finally {
    setTimeout(() => n.dismiss(id), 700);
  }
}

/// Parse + validate an imported bundle file; returns the typed bundle or throws.
export async function importBundle(file: File): Promise<AssetBundle> {
  const id = notify.progress("Importing asset", file.name);
  const n = useNotify.getState();
  try {
    const text = await file.text();
    n.update(id, { message: "Validating…", progress: 50 });
    const parsed = assetBundleSchema.parse(JSON.parse(text));
    if (parsed.format > 1) {
      throw new Error(`unsupported asset format ${parsed.format} (max 1)`);
    }
    n.update(id, { progress: 100 });
    notify.success("Asset imported", parsed.name);
    return parsed;
  } catch (e) {
    notify.error("Import failed", String(e instanceof Error ? e.message : e));
    throw e;
  } finally {
    setTimeout(() => n.dismiss(id), 700);
  }
}
