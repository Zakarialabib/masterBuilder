import { useRef, useState, type DragEvent } from "react";
import {
  UploadCloud,
  FileText,
  Database,
  FileJson,
  FileCheck2,
  Loader2,
  X,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
import { ipc } from "@/bindings/internal";
import type {
  DbImportKind,
  DbImportResult,
  ModuleManifest,
  ManifestSignature,
} from "@/bindings/internal";
import { notify, useNotify } from "@/stores/notifications";

export interface ImportDropzoneProps {
  /** Called after a successful import with the backend result. */
  onImported?: (res: DbImportResult) => void;
  /** Called when the import rejects; receives the stringified error. */
  onError?: (msg: string) => void;
}

type StagedDb = {
  mode: "db";
  file: File;
  kind: DbImportKind;
  note: string;
};

type StagedModule = {
  mode: "module";
  file: File;
  manifest: ModuleManifest;
  note: string;
  /** null = not yet checked, boolean = Ed25519 verify result. */
  signed: boolean | null;
  verifying: boolean;
};

type StagedFile = StagedDb | StagedModule;

const ACCEPT = ".module,.json,.sql,.db,.sqlite";

function looksLikeManifest(text: string): ModuleManifest | null {
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    // A module manifest exposes id + classification + capabilities and is NOT
    // a DB table-bundle (which has `tables`). Keep these disjoint so a
    // `{"tables":{}}` JSON still routes to the DB importer.
    if (
      typeof obj.id === "string" &&
      typeof obj.classification === "string" &&
      Array.isArray(obj.capabilities) &&
      !("tables" in obj)
    ) {
      return obj as unknown as ModuleManifest;
    }
    return null;
  } catch {
    return null;
  }
}

function detectDbKind(name: string): DbImportKind | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "sql") return "Sql";
  if (ext === "db" || ext === "sqlite") return "Db";
  if (ext === "json") return "Bundle";
  return null;
}

function noteFor(kind: DbImportKind): string {
  switch (kind) {
    case "Sql":
      return "Executes the SQL statements in this file against the active database.";
    case "Db":
      return "Copies the tables and rows from this SQLite database into the active database.";
    case "Bundle":
      return "Loads the JSON table bundle ({ tables: { name: [ … ] } }) into the active database.";
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function readContent(file: File, kind: DbImportKind): Promise<string> {
  if (kind === "Db") {
    const buf = await file.arrayBuffer();
    return arrayBufferToBase64(buf);
  }
  return file.text();
}

/**
 * Controlled presentational dropzone. Selects a file, shows a staged preview
 * (detected kind + what will happen), then applies on an explicit "Import"
 * click. Consumes the existing `ipc.dbImportFile` binding for DB files, and the
 * Ed25519 `ipc.moduleVerify` / `ipc.catalogInstall` surface for `.module` /
 * manifest JSON dropped into the workspace — surfacing a clear
 * signed ✓ / unsigned ⚠ state before install.
 */
export function ImportDropzone({ onImported, onError }: ImportDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [staged, setStaged] = useState<StagedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);

    const dbKind = detectDbKind(file.name);
    if (dbKind) {
      setStaged({ mode: "db", file, kind: dbKind, note: noteFor(dbKind) });
      return;
    }

    // `.module` or a manifest-shaped `.json` → module verify/install flow.
    if (file.name.toLowerCase().endsWith(".module") || dbKind !== null) {
      try {
        const text = await file.text();
        const manifest = looksLikeManifest(text);
        if (manifest) {
          const stagedModule: StagedModule = {
            mode: "module",
            file,
            manifest,
            note: `Module manifest "${manifest.id}" will be verified and installed into the catalog.`,
            signed: null,
            verifying: true,
          };
          setStaged(stagedModule);
          // Surface Ed25519 state immediately (don't block the UI on it).
          if (manifest.signature) {
            try {
              const ok = await ipc.moduleVerify(
                manifest,
                manifest.signature as ManifestSignature,
              );
              setStaged((s) =>
                s && s.mode === "module" && s.file === file
                  ? { ...s, signed: ok, verifying: false }
                  : s,
              );
            } catch {
              setStaged((s) =>
                s && s.mode === "module" && s.file === file
                  ? { ...s, signed: false, verifying: false }
                  : s,
              );
            }
          } else {
            setStaged((s) =>
              s && s.mode === "module" && s.file === file
                ? { ...s, signed: false, verifying: false }
                : s,
            );
          }
          return;
        }
      } catch {
        // fall through to unsupported
      }
    }

    notify.error(
      "Unsupported file",
      `Expected .module, .sql, .db, .sqlite or .json, got "${file.name}".`,
    );
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    void pick(e.dataTransfer.files?.[0]);
  };

  const reset = () => {
    setStaged(null);
    setError(null);
  };

  const onImport = async () => {
    if (!staged || busy) return;
    setBusy(true);
    if (staged.mode === "db") {
      const id = notify.progress("Importing", staged.file.name);
      try {
        const content = await readContent(staged.file, staged.kind);
        const res = await ipc.dbImportFile({ kind: staged.kind, content });
        notify.success("Import complete", `Inserted into ${res.tables.length} tables`);
        onImported?.(res);
        reset();
      } catch (e) {
        const msg = String(e);
        notify.error("Import failed", msg);
        setError(msg);
        onError?.(msg);
      } finally {
        setTimeout(() => useNotify.getState().dismiss(id), 600);
        setBusy(false);
      }
    } else {
      // Module: verify (if not yet) then install into the catalog.
      const id = notify.progress("Installing module", staged.manifest.id);
      try {
        let signed = staged.signed;
        if (signed === null && staged.manifest.signature) {
          signed = await ipc.moduleVerify(
            staged.manifest,
            staged.manifest.signature as ManifestSignature,
          );
          setStaged((s) => (s && s.mode === "module" ? { ...s, signed } : s));
        }
        if (signed === false && staged.manifest.signature) {
          notify.error(
            "Signature invalid",
            `Manifest "${staged.manifest.id}" failed Ed25519 verification.`,
          );
        }
        await ipc.catalogInstall(staged.manifest.id);
        notify.success("Module installed", `${staged.manifest.name} is ready to use.`);
        onImported?.({ statements: 0, tables: [] });
        reset();
      } catch (e) {
        const msg = String(e);
        notify.error("Install failed", msg);
        setError(msg);
        onError?.(msg);
      } finally {
        setTimeout(() => useNotify.getState().dismiss(id), 700);
        setBusy(false);
      }
    }
  };

  const stagedModule = staged?.mode === "module" ? staged : null;

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0] ?? undefined)}
      />

      {!staged ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
            dragOver
              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
              : "border-[var(--border)] hover:border-[var(--accent)]/60"
          }`}
        >
          <UploadCloud className="h-7 w-7 text-[var(--text-muted)]" />
          <p className="text-sm text-[var(--text)]">
            Drop a <span className="font-medium">.module</span>,{" "}
            <span className="font-medium">.db</span>/.sqlite,{" "}
            <span className="font-medium">.sql</span> or{" "}
            <span className="font-medium">.json</span> file here
          </p>
          <p className="text-xs text-[var(--text-muted)]">or click to browse</p>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {staged.mode === "db" ? (
                staged.kind === "Sql" ? (
                  <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : staged.kind === "Db" ? (
                  <Database className="h-4 w-4 shrink-0 text-sky-400" />
                ) : (
                  <FileJson className="h-4 w-4 shrink-0 text-violet-400" />
                )
              ) : (
                <FileCheck2 className="h-4 w-4 shrink-0 text-amber-400" />
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-[var(--text)]">
                  {staged.file.name}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  {staged.mode === "db" ? (
                    <>
                      Detected: <span className="font-medium">{staged.kind}</span>
                    </>
                  ) : (
                    <>
                      Module: <span className="font-medium">{staged.manifest.id}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
            {!busy && (
              <button
                onClick={reset}
                className="shrink-0 rounded p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
                aria-label="Clear selection"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Ed25519 surfacing for module manifests */}
          {stagedModule && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                stagedModule.verifying
                  ? "bg-white/[0.06] text-[var(--text-muted)]"
                  : stagedModule.signed
                    ? "bg-emerald-500/15 text-emerald-300"
                    : "bg-amber-500/15 text-amber-300"
              }`}
              title="Ed25519 manifest signature"
            >
              {stagedModule.verifying ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" /> Verifying…
                </>
              ) : stagedModule.signed ? (
                <>
                  <ShieldCheck className="h-3 w-3" /> Signed ✓
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3 w-3" /> Unsigned ⚠
                </>
              )}
            </span>
          )}

          <p className="text-xs text-[var(--text-muted)]">{staged.note}</p>

          {error && (
            <p className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={onImport}
              disabled={busy}
              className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-emerald-500 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {busy ? "Working…" : staged.mode === "db" ? "Import" : "Install module"}
            </button>
            <button
              onClick={reset}
              disabled={busy}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] transition-colors hover:bg-[var(--ring)] disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ImportDropzone;
