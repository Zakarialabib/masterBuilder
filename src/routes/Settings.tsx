import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useConfig, useModules } from "@/hooks";
import { useLicense, useActivateLicense } from "@/hooks/useLicense";
import {
  ipc,
  type ModuleInfo,
  type ConfigField,
} from "@/bindings/internal";
import { notify } from "@/stores/notifications";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { useTheme } from "@/components/theme/ThemeProvider";
import { AppConfigPanel } from "@/components/settings/AppConfigPanel";
import { ValidatedForm } from "@/components/data/ValidatedForm";
import { type FieldSchema } from "@/components/data/validation";
import { Palette, KeyRound, Sparkles, Boxes, AlertTriangle } from "lucide-react";

export function Settings() {
  const { query } = useConfig();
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

      {/* V3 — Appearance & theme (live controls via ThemeSwitcher) */}
      <Card padding="md">
        <div className="mb-3 flex items-center gap-2">
          <Palette className="h-4 w-4 text-amber-300" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Appearance &amp; theme</h2>
        </div>
        <ThemeSwitcher />
      </Card>

      {/* V4 — structured App configuration surface */}
      <AppConfigPanel />

      <LicensePanel />

      <ModulesPanel />

      <DangerZone />
    </div>
  );
}

function DangerZone() {
  const { resetTheme } = useTheme();
  const qc = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const resetThemeOnly = () => {
    resetTheme();
    notify.success("Theme reset", "Reverted to defaults");
  };

  const resetAll = async () => {
    try {
      await ipc.dbReset();
      await ipc.configReset();
      resetTheme();
      await qc.invalidateQueries();
      notify.success("Reset complete", "Everything restored to defaults");
    } catch (e) {
      notify.error("Reset failed", String(e instanceof Error ? e.message : e));
    } finally {
      setConfirmOpen(false);
    }
  };

  return (
    <Card padding="md">
      <div className="mb-3 flex items-center gap-2">
        <AlertTriangle className="h-4 w-4 text-rose-400" />
        <h2 className="text-sm font-semibold text-[var(--text)]">Danger zone</h2>
      </div>
      <p className="mb-3 text-sm text-[var(--text-muted)]">
        Reset parts of the app. These actions cannot be undone.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={resetThemeOnly}
          className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--ring)]"
        >
          Reset theme to default
        </button>
        <button
          onClick={() => setConfirmOpen(true)}
          className="rounded-md bg-rose-500/90 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-500"
        >
          Reset everything (start fresh)
        </button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        title="Reset everything?"
        message="This drops all dynamic tables, clears app config + module settings, and reverts the theme to defaults. This cannot be undone."
        confirmLabel="Reset everything"
        onConfirm={resetAll}
        onCancel={() => setConfirmOpen(false)}
      />
    </Card>
  );
}

function ModulesPanel() {
  const { data: modules, isLoading } = useModules();

  return (
    <Card padding="md">
      <div className="mb-3 flex items-center gap-2">
        <Boxes className="h-4 w-4 text-sky-400" />
        <h2 className="text-sm font-semibold text-[var(--text)]">Modules</h2>
      </div>
      <p className="mb-3 text-sm text-[var(--text-muted)]">
        Enable modules and edit their per-module configuration.
      </p>
      {isLoading && (
        <p className="text-sm text-[var(--text-muted)]">Loading modules…</p>
      )}
      {!isLoading && modules?.length === 0 && (
        <p className="text-sm text-[var(--text-muted)]">No modules available.</p>
      )}
      <div className="space-y-4">
        {modules?.map((m) => (
          <ModuleRow key={m.id} module={m} />
        ))}
      </div>
    </Card>
  );
}

function ModuleRow({ module }: { module: ModuleInfo }) {
  const [open, setOpen] = useState(false);
  const hasConfig = !!module.config_fields && module.config_fields.length > 0;

  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-[var(--text)]">{module.name}</span>
        <ModuleStatusBadge status={module.status} />
        <ModuleToggle id={module.id} status={module.status} name={module.name} />
        {hasConfig && (
          <button
            onClick={() => setOpen((v) => !v)}
            className="ml-auto rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            {open ? "Hide config" : "Edit config"}
          </button>
        )}
      </div>
      {hasConfig && open && <ModuleConfigForm module={module} />}
    </div>
  );
}

function ModuleStatusBadge({ status }: { status: string }) {
  const running = status === "active" || status === "running";
  const tone = running
    ? "bg-emerald-500/15 text-emerald-300"
    : "bg-neutral-500/15 text-[var(--text-muted)]";
  return (
    <span className={`rounded px-2 py-0.5 text-xs capitalize ${tone}`}>
      {status}
    </span>
  );
}

function ModuleToggle({
  id,
  status,
  name,
}: {
  id: string;
  status: string;
  name: string;
}) {
  const running = status === "active" || status === "running";
  const toggle = useMutation({
    mutationFn: () => (running ? ipc.moduleStop(id) : ipc.moduleStart(id)),
    onSuccess: () =>
      notify.success(running ? `Stopped ${name}` : `Started ${name}`),
    onError: () => notify.error("Module action failed", name),
  });
  return (
    <button
      disabled={toggle.isPending}
      onClick={() => toggle.mutate()}
      className="rounded-md bg-[var(--accent)] px-2 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
    >
      {running ? "Stop" : "Start"}
    </button>
  );
}

function toFieldSchema(cf: ConfigField): FieldSchema {
  const base = {
    name: cf.key,
    label: cf.label,
    nullable: !cf.required,
    help: cf.hint,
  };
  switch (cf.type) {
    case "number":
      return { ...base, type: "number" };
    case "boolean":
      return { ...base, type: "boolean" };
    case "select": {
      const options = (
        cf as unknown as { options?: { value: string; label: string }[] }
      ).options;
      return { ...base, type: "select", options: options ?? [] };
    }
    case "string":
    case "secret":
    default:
      return { ...base, type: "text" };
  }
}

function ModuleConfigForm({ module }: { module: ModuleInfo }) {
  const { data: initial } = useQuery({
    queryKey: ["module-config", module.id],
    queryFn: () => ipc.configGetModule(module.id),
  });

  const fields = useMemo(
    () => (module.config_fields ?? []).map(toFieldSchema),
    [module.config_fields]
  );

  const save = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      for (const key of Object.keys(values)) {
        await ipc.configSetModule(module.id, key, String(values[key]));
      }
    },
    onSuccess: () => notify.success("Module config saved", module.name),
    onError: () => notify.error("Failed to save module config", module.name),
  });

  return (
    <div className="mt-3">
      <ValidatedForm
        fields={fields}
        initial={initial ?? {}}
        onSubmit={(values) => save.mutateAsync(values)}
        submitLabel="Save config"
        isPending={save.isPending}
      />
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
