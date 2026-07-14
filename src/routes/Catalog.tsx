import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  Store,
  Search,
  CheckCircle2,
  Download,
  Link as LinkIcon,
  Plus,
  X,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  Globe,
} from "lucide-react";
import { ipc } from "@/bindings/internal";
import type {
  CatalogEntry,
  ModuleClassification,
  ManifestSignature,
  ModuleManifest,
} from "@/bindings/internal";
import { notify, useNotify } from "@/stores/notifications";
import { StaggerGroup, StaggerItem } from "@/components/ui/PageTransition";
import { PageHeader } from "@/components/ui/PageHeader";

/**
 * Reactive glass-mode flag. `.glass-surface` only renders correctly under
 * `html[data-surface="glass"]` (its `--glass-*` tokens live there); outside
 * glass mode it would flatten a card's border to transparent. Gate the class
 * on this so non-glass themes keep their solid surfaces untouched.
 */
function useIsGlass(): boolean {
  const [isGlass, setIsGlass] = useState(
    () =>
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-surface") === "glass",
  );
  useEffect(() => {
    const el = document.documentElement;
    const update = () => setIsGlass(el.getAttribute("data-surface") === "glass");
    update();
    const observer = new MutationObserver(update);
    observer.observe(el, {
      attributes: true,
      attributeFilter: ["data-surface"],
    });
    return () => observer.disconnect();
  }, []);
  return isGlass;
}

const classificationLabel: Record<ModuleClassification, string> = {
  infrastructure: "Infrastructure",
  optional: "Optional",
  app: "App",
};

const classificationStyle: Record<ModuleClassification, string> = {
  infrastructure: "bg-violet-500/15 text-violet-300",
  optional: "bg-sky-500/15 text-sky-300",
  app: "bg-emerald-500/15 text-emerald-300",
};

const providesGroups = (entry: CatalogEntry) =>
  [
    { label: "Tables", items: entry.tables },
    { label: "Events", items: entry.events },
    { label: "Capabilities", items: entry.capabilities },
    { label: "Config", items: entry.config_keys },
  ].filter((g) => g.items.length > 0);

/** Ed25519 surfacing. `signed` comes from the canonical ModuleInfo.signed map. */
function SignedBadge({
  signed,
  className = "",
}: {
  signed: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
        signed
          ? "bg-emerald-500/15 text-emerald-300"
          : "bg-amber-500/15 text-amber-300"
      } ${className}`}
      title={
        signed
          ? "Ed25519 manifest signature verified"
          : "No Ed25519 signature — treat as untrusted"
      }
    >
      {signed ? (
        <ShieldCheck className="h-3 w-3" />
      ) : (
        <ShieldAlert className="h-3 w-3" />
      )}
      {signed ? "Signed" : "Unsigned"}
    </span>
  );
}

function ProvidesSection({ entry }: { entry: CatalogEntry }) {
  const groups = providesGroups(entry);
  if (groups.length === 0) return null;
  return (
    <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
      <div className="text-[10px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
        Provides
      </div>
      <div className="space-y-1.5">
        {groups.map((g) => (
          <div key={g.label} className="flex flex-wrap items-center gap-1.5">
            <span className="w-20 shrink-0 text-xs text-[var(--text-muted)]">
              {g.label}
            </span>
            <div className="flex flex-wrap gap-1">
              {g.items.map((item) => (
                <span
                  key={item}
                  className="rounded-md bg-white/[0.04] px-1.5 py-0.5 text-xs text-[var(--text-muted)]"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Catalog() {
  const navigate = useNavigate();
  const isGlass = useIsGlass();
  const reduce = useReducedMotion();
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [signedMap, setSignedMap] = useState<Map<string, boolean>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [installing, setInstalling] = useState<string | null>(null);
  const [urlOpen, setUrlOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CatalogEntry | null>(null);
  const [previewSigned, setPreviewSigned] = useState<boolean | null>(null);
  const [previewInstalled, setPreviewInstalled] = useState<CatalogEntry | null>(
    null,
  );
  // The URL the preview was fetched from (so the install button can use the
  // remote install path instead of the local catalog dir).
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  // Phase E (full remote registry)
  const [registryOpen, setRegistryOpen] = useState(false);
  const [registryUrl, setRegistryUrl] = useState("");
  const [registryEntries, setRegistryEntries] = useState<CatalogEntry[]>([]);
  const [registryLoading, setRegistryLoading] = useState(false);
  const [registryError, setRegistryError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    try {
      const [list, modules] = await Promise.all([
        ipc.catalogList(),
        ipc.modulesList(),
      ]);
      setEntries(list);
      const m = new Map<string, boolean>();
      for (const mod of modules) m.set(mod.id, mod.signed);
      setSignedMap(m);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const install = async (entry: CatalogEntry) => {
    if (installing) return;
    const toastId = notify.progress(`Installing ${entry.name}`, "Copying manifest…");
    const n = useNotify.getState();
    setInstalling(entry.id);
    try {
      n.update(toastId, { message: "Rescanning & activating…", progress: 60 });
      await ipc.catalogInstall(entry.id);
      n.update(toastId, { progress: 100 });
      notify.success("Installed", `${entry.name} is ready to use.`);
      await refetch();
    } catch (e) {
      notify.error(
        "Install failed",
        String(e instanceof Error ? e.message : e),
      );
    } finally {
      setInstalling(null);
      setTimeout(() => n.dismiss(toastId), 700);
    }
  };

  const resetUrlPanel = () => {
    setUrlOpen(false);
    setUrl("");
    setFetchError(null);
    setPreview(null);
    setPreviewSigned(null);
    setPreviewInstalled(null);
    setPreviewUrl(null);
    setFetching(false);
  };

  const fetchFromUrl = async () => {
    const trimmed = url.trim();
    if (!trimmed || fetching) return;
    setFetching(true);
    setFetchError(null);
    setPreview(null);
    setPreviewSigned(null);
    setPreviewInstalled(null);
    try {
      const entry = await ipc.catalogFetch(trimmed);
      setPreview(entry);
      setPreviewUrl(trimmed);
      // Surface Ed25519 state before install. Prefer a live verify if the
      // fetched entry carries a detached signature; otherwise fall back to the
      // canonical ModuleInfo.signed map (the authoritative source).
      let signed: boolean | null = signedMap.get(entry.id) ?? null;
      const maybeSig = (entry as unknown as { signature?: ManifestSignature })
        .signature;
      if (maybeSig) {
        try {
          signed = await ipc.moduleVerify(
            entry as unknown as ModuleManifest,
            maybeSig,
          );
        } catch {
          signed = false;
        }
      }
      setPreviewSigned(signed);
    } catch (e) {
      const message = String(e instanceof Error ? e.message : e);
      setFetchError(message);
      notify.error("Fetch failed", message);
    } finally {
      setFetching(false);
    }
  };

  const installFromPreview = async () => {
    if (!preview) return;
    const entry = preview;
    const toastId = notify.progress(`Installing ${entry.name}`, "Copying manifest…");
    const n = useNotify.getState();
    setInstalling(entry.id);
    try {
      n.update(toastId, { message: "Rescanning & activating…", progress: 60 });
      // URL-fetched previews live outside the local catalog dir, so install
      // from the remote URL; fall back to the local catalog install only when
      // no source URL is known.
      if (previewUrl) {
        await ipc.catalogInstallRemote(previewUrl);
      } else {
        await ipc.catalogInstall(entry.id);
      }
      n.update(toastId, { progress: 100 });
      notify.success("Installed", `${entry.name} is ready to use.`);
      setPreviewInstalled(entry);
      await refetch();
    } catch (e) {
      notify.error(
        "Install failed",
        String(e instanceof Error ? e.message : e),
      );
    } finally {
      setInstalling(null);
      setTimeout(() => n.dismiss(toastId), 700);
    }
  };

  // Phase E: remote registry index fetch + remote install.
  const fetchRegistry = async () => {
    const trimmed = registryUrl.trim();
    if (!trimmed || registryLoading) return;
    setRegistryLoading(true);
    setRegistryError(null);
    try {
      const list = await ipc.catalogRegistryFetch(trimmed);
      setRegistryEntries(list);
      if (list.length === 0) {
        notify.info("Registry empty", "No entries returned by the index.");
      }
    } catch (e) {
      const message = String(e instanceof Error ? e.message : e);
      setRegistryError(message);
      notify.error("Registry fetch failed", message);
    } finally {
      setRegistryLoading(false);
    }
  };

  const installRemote = async (entry: CatalogEntry) => {
    if (!entry.manifest_url) {
      notify.error("No manifest URL", `${entry.name} has no remote manifest URL.`);
      return;
    }
    const toastId = notify.progress(`Installing ${entry.name}`, "Downloading manifest…");
    const n = useNotify.getState();
    setInstalling(entry.id);
    try {
      n.update(toastId, { message: "Rescanning & activating…", progress: 60 });
      await ipc.catalogInstallRemote(entry.manifest_url);
      n.update(toastId, { progress: 100 });
      notify.success("Installed", `${entry.name} v${entry.version} installed.`);
      await refetch();
    } catch (e) {
      notify.error("Install failed", String(e instanceof Error ? e.message : e));
    } finally {
      setInstalling(null);
      setTimeout(() => n.dismiss(toastId), 700);
    }
  };

  const filtered = entries.filter(
    (e) =>
      !query ||
      e.name.toLowerCase().includes(query.toLowerCase()) ||
      e.id.toLowerCase().includes(query.toLowerCase()),
  );

  const installedCount = entries.filter((e) => e.installed).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Catalog"
        description="Browse modules available in your local catalog and install them into the workspace. Entries already present are marked as installed."
        icon={<Store className="h-4 w-4" />}
        meta={
          <>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{installedCount}</span> installed
            </span>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{entries.length}</span> available
            </span>
          </>
        }
      >
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
            <Search className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by name or id…"
              className="w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
          <button
            onClick={() => (urlOpen ? resetUrlPanel() : setUrlOpen(true))}
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-medium text-[var(--text)] transition hover:bg-[var(--ring)]"
          >
            <Plus className="h-4 w-4" />
            Add from URL
          </button>
          <button
            onClick={() => setRegistryOpen((v) => !v)}
            className="flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-medium text-[var(--text)] transition hover:bg-[var(--ring)]"
          >
            <Globe className="h-4 w-4" />
            Remote registry
          </button>
        </div>
      </PageHeader>

      <AnimatePresence>
        {urlOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={reduce ? { duration: 0.15 } : { duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl shadow-black/20">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <LinkIcon className="h-4 w-4 text-[var(--accent)]" />
                  Add module from manifest URL
                </div>
                <button
                  onClick={resetUrlPanel}
                  className="rounded-md p-1 text-[var(--text-muted)] transition hover:bg-[var(--ring)] hover:text-[var(--text)]"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                className="mt-3 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void fetchFromUrl();
                }}
              >
                <div className="flex flex-1 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5">
                  <LinkIcon className="h-4 w-4 text-[var(--text-muted)]" />
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/manifest.json"
                    className="w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!url.trim() || fetching}
                  className="flex shrink-0 items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  {fetching ? "Fetching…" : "Fetch"}
                </button>
              </form>

              {fetchError && (
                <p className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {fetchError}
                </p>
              )}

              {previewInstalled && (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    {previewInstalled.name} installed
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigate(`/modules/${previewInstalled.id}`)}
                      className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
                    >
                      Open in builder <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      onClick={resetUrlPanel}
                      className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm text-[var(--text)] transition hover:bg-[var(--ring)]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}

              {preview && !previewInstalled && (
                <div className={`mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-4${isGlass ? " glass-surface" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text)]">
                        {preview.name}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {preview.id} · v{preview.version}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {previewSigned !== null && (
                        <SignedBadge signed={previewSigned} />
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
                          classificationStyle[preview.classification]
                        }`}
                      >
                        {classificationLabel[preview.classification] ??
                          preview.classification}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-3 text-sm text-[var(--text-muted)]">
                    {preview.description}
                  </p>
                  <ProvidesSection entry={preview} />
                  <pre className="mt-3 max-h-40 overflow-auto rounded-md bg-black/30 p-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    {JSON.stringify(preview, null, 2).slice(0, 1200)}
                  </pre>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    {preview.installed ? (
                      <button
                        onClick={() => navigate(`/modules/${preview.id}`)}
                        className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
                      >
                        Open in builder <ArrowRight className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        onClick={() => void installFromPreview()}
                        disabled={installing === preview.id}
                        className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Download className="h-4 w-4" />
                        {installing === preview.id ? "Installing…" : "Install"}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isLoading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      )}

      {!isLoading && entries.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Store className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-[var(--text)]">Catalog is empty</h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-muted)]">
            Drop module manifests into{" "}
            <code className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">
              module-manifests/
            </code>{" "}
            and click <em>Rescan</em> to populate the catalog.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              onClick={() => void refetch()}
              className="rounded-md bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              Rescan catalog
            </button>
          </div>
        </div>
      )}

      {!isLoading && entries.length > 0 && filtered.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-muted)]">
            No modules match <span className="font-medium text-[var(--text)]">"{query}"</span>.
          </p>
          <button
            onClick={() => setQuery("")}
            className="mt-3 text-xs text-[var(--accent)] hover:underline"
          >
            Clear filter
          </button>
        </div>
      )}

      <StaggerGroup>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {filtered.map((e) => {
              const signed = signedMap.get(e.id) ?? false;
              return (
                <StaggerItem key={e.id} layout>
                  <motion.div
                    layout
                    initial={{ opacity: 0, y: 18, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    whileHover={{ y: -4 }}
                    className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl shadow-black/20${isGlass ? " glass-surface" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--text)]">{e.name}</div>
                        <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {e.id} · v{e.version}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
                            classificationStyle[e.classification]
                          }`}
                        >
                          {classificationLabel[e.classification] ?? e.classification}
                        </span>
                        <SignedBadge signed={signed} />
                      </div>
                    </div>

                    <div className="mt-3 flex-1">
                      <p className="line-clamp-3 text-sm text-[var(--text-muted)]">
                        {e.description}
                      </p>
                      <ProvidesSection entry={e} />
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      {e.installed ? (
                        <div className="flex items-center gap-2">
                          <span className="flex items-center gap-1.5 rounded-md bg-emerald-600/15 px-2.5 py-1.5 text-xs font-medium text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" /> Installed
                          </span>
                          <button
                            onClick={() => navigate(`/modules/${e.id}`)}
                            className="flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--ring)] hover:text-[var(--text)]"
                          >
                            Open in builder <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => void install(e)}
                          disabled={installing === e.id}
                          className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Download className="h-4 w-4" />
                          {installing === e.id ? "Installing…" : "Install"}
                        </button>
                      )}
                      <button
                        onClick={() => navigate(`/modules/${e.id}`)}
                        className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--ring)] hover:text-[var(--text)]"
                      >
                        Details
                      </button>
                    </div>
                  </motion.div>
                </StaggerItem>
              );
            })}
          </AnimatePresence>
        </div>
      </StaggerGroup>

      {/* Phase E: full remote registry */}
      <AnimatePresence>
        {registryOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={reduce ? { duration: 0.15 } : { duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl shadow-black/20">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                  <Globe className="h-4 w-4 text-[var(--accent)]" />
                  Remote module registry
                </div>
                <button
                  onClick={() => setRegistryOpen(false)}
                  className="rounded-md p-1 text-[var(--text-muted)] transition hover:bg-[var(--ring)] hover:text-[var(--text)]"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                className="mt-3 flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void fetchRegistry();
                }}
              >
                <div className="flex flex-1 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5">
                  <Globe className="h-4 w-4 text-[var(--text-muted)]" />
                  <input
                    value={registryUrl}
                    onChange={(e) => setRegistryUrl(e.target.value)}
                    placeholder="https://registry.example.com/index.json"
                    className="w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!registryUrl.trim() || registryLoading}
                  className="flex shrink-0 items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" />
                  {registryLoading ? "Fetching…" : "Fetch registry"}
                </button>
              </form>

              {registryError && (
                <p className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {registryError}
                </p>
              )}

              {registryEntries.length > 0 && (
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {registryEntries.map((e) => (
                    <div
                      key={e.id}
                      className={`flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4${isGlass ? " glass-surface" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--text)]">{e.name}</div>
                          <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {e.id} · v{e.version}
                          </div>
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide ${
                            classificationStyle[e.classification]
                          }`}
                        >
                          {classificationLabel[e.classification] ?? e.classification}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-3 text-sm text-[var(--text-muted)]">
                        {e.description}
                      </p>
                      <div className="mt-4 flex items-center justify-between gap-2">
                        {e.installed ? (
                          <span className="flex items-center gap-1.5 rounded-md bg-emerald-600/15 px-2.5 py-1.5 text-xs font-medium text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" /> Installed
                          </span>
                        ) : (
                          <button
                            onClick={() => void installRemote(e)}
                            disabled={installing === e.id || !e.manifest_url}
                            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Download className="h-4 w-4" />
                            {installing === e.id ? "Installing…" : "Install"}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
