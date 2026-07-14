import { ScrollText, Filter, Inbox, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { LogEntry } from "@/bindings/internal";
import { useLogs } from "@/hooks";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";

const LEVELS = ["ALL", "INFO", "WARN", "ERROR"] as const;
type LevelFilter = (typeof LEVELS)[number];

const LEVEL_META: Record<Exclude<LevelFilter, "ALL">, { color: string; icon: typeof Inbox }> = {
  INFO: { color: "text-emerald-400", icon: Inbox },
  WARN: { color: "text-amber-400", icon: Filter },
  ERROR: { color: "text-rose-400", icon: ScrollText },
};

export function Logs() {
  const { data, isLoading } = useLogs();
  const [level, setLevel] = useState<LevelFilter>("ALL");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const list = data ?? [];
    return list
      .filter((l) => level === "ALL" || l.level === level)
      .filter(
        (l) =>
          !query ||
          l.message.toLowerCase().includes(query.toLowerCase()) ||
          l.target.toLowerCase().includes(query.toLowerCase()),
      );
  }, [data, level, query]);

  const counts = useMemo(() => {
    const list = data ?? [];
    return {
      all: list.length,
      info: list.filter((l) => l.level === "INFO").length,
      warn: list.filter((l) => l.level === "WARN").length,
      error: list.filter((l) => l.level === "ERROR").length,
    };
  }, [data]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Logs"
        description="Live ring buffer of every log entry (max 1000). Filter by level or search by target / message."
        icon={<ScrollText className="h-4 w-4" />}
        meta={
          <>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{counts.all}</span> total
            </span>
            <span className="rounded-md bg-emerald-500/15 px-2 py-1 text-xs text-emerald-300">
              <span className="font-medium">{counts.info}</span> info
            </span>
            <span className="rounded-md bg-amber-500/15 px-2 py-1 text-xs text-amber-300">
              <span className="font-medium">{counts.warn}</span> warn
            </span>
            <span className="rounded-md bg-rose-500/15 px-2 py-1 text-xs text-rose-300">
              <span className="font-medium">{counts.error}</span> error
            </span>
          </>
        }
      />

      <Card padding="md">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
            {LEVELS.map((l) => {
              const active = l === level;
              const meta = l === "ALL" ? null : LEVEL_META[l];
              return (
                <button
                  key={l}
                  onClick={() => setLevel(l)}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                  }`}
                >
                  {meta && <meta.icon className={`h-3.5 w-3.5 ${meta.color}`} />}
                  {l}
                </button>
              );
            })}
          </div>

          <div className="ml-auto flex flex-1 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="filter by target or message…"
              className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>
        </div>

        {isLoading ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">Loading…</p>
        ) : (
          <div className="max-h-[60vh] space-y-0.5 overflow-auto rounded border border-[var(--border)] bg-black/40 p-3 font-mono text-xs">
            {filtered.map((l: LogEntry, i: number) => (
              <div key={i} className="flex gap-2">
                <span className="shrink-0 text-[var(--text-muted)]">{l.ts}</span>
                <span
                  className={`shrink-0 ${
                    l.level === "ERROR"
                      ? "text-rose-400"
                      : l.level === "WARN"
                        ? "text-amber-400"
                        : "text-emerald-400"
                  }`}
                >
                  {l.level}
                </span>
                <span className="shrink-0 text-[var(--text-muted)]">{l.target}</span>
                <span className="truncate text-[var(--text)]">{l.message}</span>
              </div>
            ))}
            {filtered.length === 0 && (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-[var(--text-muted)]">
                <Inbox className="h-6 w-6" />
                {data?.length === 0
                  ? "No log entries yet. Run something to populate the buffer."
                  : "No entries match the current filter."}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
