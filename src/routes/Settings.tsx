import { useConfig } from "@/hooks";
import { useUi } from "@/stores";
import { useLicense, useActivateLicense } from "@/hooks/useLicense";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Sun, Moon, Flag, KeyRound, Sparkles, Palette } from "lucide-react";

export function Settings() {
  const { query, setFlag } = useConfig();
  const { dark, toggleDark } = useUi();
  const flags = query.data?.feature_flags ?? {};
  const suite = query.data?.active_suite ?? "—";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Tune appearance, feature flags, license & active suite. Most changes apply immediately."
        icon={<Palette className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            Active suite · <span className="font-medium text-[var(--text)]">{suite}</span>
          </span>
        }
      />

      {/* Appearance */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2">
          <Sun className="h-4 w-4 text-amber-300" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Appearance</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={toggleDark}
            className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm hover:bg-[var(--surface-2)]"
          >
            {dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {dark ? "Switch to light" : "Switch to dark"}
          </button>
          <span className="text-xs text-[var(--text-muted)]">
            Use the theme picker in the top bar for accent + glass.
          </span>
        </div>
      </Card>

      {/* Feature flags */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2">
          <Flag className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Feature flags</h2>
          <span className="ml-auto text-xs text-[var(--text-muted)]">
            {Object.keys(flags).length} configured
          </span>
        </div>
        <p className="mb-3 text-sm text-[var(--text-muted)]">
          Tool toggles that activate optional modules (mirrors sibling <code className="rounded bg-[var(--bg)] px-1">FEATURE_FLAGS</code>).
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {Object.keys(flags).length === 0 && (
            <div className="col-span-full rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-4 text-center text-sm text-[var(--text-muted)]">
              No flags configured.
            </div>
          )}
          {Object.entries(flags).map(([k, v]) => (
            <label
              key={k}
              className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-2 text-sm"
            >
              <input
                type="checkbox"
                checked={v}
                onChange={(e) => setFlag.mutate({ key: k, value: e.target.checked })}
                className="h-4 w-4"
              />
              <span className="truncate text-[var(--text)]">{k}</span>
            </label>
          ))}
        </div>
      </Card>

      <LicensePanel />
    </div>
  );
}

function LicensePanel() {
  const { data: lic, isLoading } = useLicense();
  const activate = useActivateLicense();

  return (
    <Card padding="md">
      <div className="mb-3 flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-violet-400" />
        <h2 className="text-sm font-semibold text-[var(--text)]">License &amp; entitlement</h2>
        <span className="ml-auto">
          <span className="rounded-md bg-violet-500/15 px-2 py-1 text-xs capitalize text-violet-300">
            {isLoading ? "…" : lic?.tier ?? "free"}
          </span>
        </span>
      </div>
      <p className="mb-3 text-sm text-[var(--text-muted)]">
        Entitlement engine gates Pro/Enterprise modules. Activate a key to unlock them.
      </p>
      <div className="flex items-center gap-3 text-sm">
        <span className="text-[var(--text-muted)]">Status:</span>
        <span
          className={`rounded px-2 py-0.5 text-xs ${
            lic?.active
              ? "bg-emerald-500/15 text-emerald-300"
              : "bg-neutral-500/15 text-[var(--text-muted)]"
          }`}
        >
          {lic?.active ? "active" : "no key"}
        </span>
      </div>
      <div className="mt-3 flex gap-2">
        <input
          id="license-key"
          placeholder="PRO-ABCD or ENT-ABCD"
          className="flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          onKeyDown={(e) => {
            if (e.key === "Enter" && e.currentTarget.value) {
              activate.mutateAsync(e.currentTarget.value).catch(() => {});
              e.currentTarget.value = "";
            }
          }}
        />
        <button
          disabled={activate.isPending}
          onClick={() => {
            const input = document.querySelector<HTMLInputElement>("#license-key");
            if (input?.value) activate.mutateAsync(input.value).catch(() => {});
          }}
          className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {activate.isPending ? "Activating…" : "Activate"}
        </button>
      </div>
    </Card>
  );
}
