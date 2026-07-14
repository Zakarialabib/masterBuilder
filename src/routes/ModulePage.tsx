import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Boxes, Table2, Zap, KeyRound, ArrowRight, Database } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { ModuleDetail } from "@/bindings/internal";
import { useModules } from "@/hooks";
import { notify } from "@/stores/notifications";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

const STATUS_STYLE: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300",
  registered: "bg-neutral-500/15 text-neutral-300",
  failed: "bg-rose-500/15 text-rose-300",
  starting: "bg-amber-500/15 text-amber-300",
  stopping: "bg-amber-500/15 text-amber-300",
};

export function ModulePage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { data: modules } = useModules();
  const [detail, setDetail] = useState<ModuleDetail | null>(null);

  useEffect(() => {
    let alive = true;
    setDetail(null);
    ipc
      .moduleManifest(id)
      .then((r) => {
        if (alive) setDetail(r);
      })
      .catch(() => {
        if (alive) notify.error("Module not found", `No manifest for "${id}".`);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  const status =
    modules?.find((m) => m.id === id)?.status ?? detail?.status ?? "registered";

  const tables = detail?.tables ?? [];
  const events = detail?.events ?? [];
  const capabilities = detail?.capabilities ?? [];
  const config = detail?.config_fields ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={detail?.name ?? id}
        description={
          detail?.description ??
          "Module detail — tables, events, capabilities and configuration."
        }
        icon={<Boxes className="h-4 w-4" />}
        meta={
          <span
            className={`rounded-md px-2 py-1 text-xs font-medium capitalize ${
              STATUS_STYLE[status] ?? STATUS_STYLE.registered
            }`}
          >
            {status}
          </span>
        }
        actions={
          tables.length > 0 ? (
            <Link
              to={`/crud?table=${tables[0]}`}
              className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              <Database className="h-4 w-4" /> Open in Crud Builder
            </Link>
          ) : undefined
        }
      />

      {!detail ? (
        <Card padding="md">
          <EmptyState
            icon={<Boxes className="h-8 w-8" />}
            title="Loading module…"
            description="Reading the manifest from the registry."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card padding="md">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <Table2 className="h-4 w-4" /> Tables
              <span className="text-[var(--text-muted)]">({tables.length})</span>
            </div>
            {tables.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                This module declares no tables.
              </p>
            ) : (
              <div className="space-y-1">
                {tables.map((t) => (
                  <button
                    key={t}
                    onClick={() => navigate(`/crud?table=${t}`)}
                    className="flex w-full items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-sm text-[var(--text)] transition-colors hover:border-[var(--ring)] hover:bg-[var(--surface-2)]"
                  >
                    <span className="font-mono">{t}</span>
                    <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />
                  </button>
                ))}
              </div>
            )}
          </Card>

          <div className="space-y-4">
            <Card padding="md">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                <Zap className="h-4 w-4" /> Capabilities
                <span className="text-[var(--text-muted)]">({capabilities.length})</span>
              </div>
              {capabilities.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">None declared.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {capabilities.map((c) => (
                    <span
                      key={c}
                      className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text-muted)]"
                    >
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </Card>

            <Card padding="md">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                <Zap className="h-4 w-4" /> Events
                <span className="text-[var(--text-muted)]">({events.length})</span>
              </div>
              {events.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No events declared.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {events.map((e) => (
                    <span
                      key={e}
                      className="rounded-md bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text-muted)]"
                    >
                      {e}
                    </span>
                  ))}
                </div>
              )}
            </Card>

            <Card padding="md">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
                <KeyRound className="h-4 w-4" /> Configuration
                <span className="text-[var(--text-muted)]">({config.length})</span>
              </div>
              {config.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">No config fields.</p>
              ) : (
                <div className="space-y-2">
                  {config.map((f) => (
                    <div
                      key={f.key}
                      className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm text-[var(--text)]">{f.key}</span>
                        <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--text-muted)]">
                          {f.type}
                        </span>
                      </div>
                      {f.label && (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">{f.label}</p>
                      )}
                      {f.hint && (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">{f.hint}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
