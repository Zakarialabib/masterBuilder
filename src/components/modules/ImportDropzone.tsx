import { useRef, useState, type DragEvent } from "react";
import { UploadCloud, FileText, Database, FileJson, Loader2, X } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { DbImportKind, DbImportResult } from "@/bindings/internal";
import { notify, useNotify } from "@/stores/notifications";

export interface ImportDropzoneProps {
  /** Called after a successful import with the backend result. */
  onImported?: (res: DbImportResult) => void;
  /** Called when the import rejects; receives the stringified error. */
  onError?: (msg: string) => void;
}

type StagedFile = {
  file: File;
  kind: DbImportKind;
  note: string;
};

const ACCEPT = ".sql,.db,.sqlite,.json";

function detectKind(name: string): DbImportKind | null {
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
 * Controlled presentational dropzone for the V1 import flow. Selects a file,
 * shows a staged preview (detected kind + what will happen), then applies on an
 * explicit "Import" click. Consumes the existing `ipc.dbImportFile` binding.
 */
export function ImportDropzone({ onImported, onError }: ImportDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [staged, setStaged] = useState<StagedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = (file: File | undefined) => {
    if (!file) return;
    const kind = detectKind(file.name);
    if (!kind) {
      notify.error(
        "Unsupported file",
        `Expected .sql, .db, .sqlite or .json, got "${file.name}".`,
      );
      return;
    }
    setError(null);
    setStaged({ file, kind, note: noteFor(kind) });
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    pick(e.dataTransfer.files?.[0]);
  };

  const reset = () => {
    setStaged(null);
    setError(null);
  };

  const onImport = async () => {
    if (!staged || busy) return;
    setBusy(true);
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
  };

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0] ?? undefined)}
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
            Drop a <span className="font-medium">.sql</span>,{" "}
            <span className="font-medium">.db</span>/.sqlite or{" "}
            <span className="font-medium">.json</span> file here
          </p>
          <p className="text-xs text-[var(--text-muted)]">or click to browse</p>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {staged.kind === "Sql" && <FileText className="h-4 w-4 shrink-0 text-emerald-400" />}
              {staged.kind === "Db" && <Database className="h-4 w-4 shrink-0 text-sky-400" />}
              {staged.kind === "Bundle" && <FileJson className="h-4 w-4 shrink-0 text-violet-400" />}
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-[var(--text)]">
                  {staged.file.name}
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  Detected: <span className="font-medium">{staged.kind}</span>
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
              {busy ? "Importing…" : "Import"}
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
