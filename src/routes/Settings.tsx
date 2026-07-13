import { useConfig } from "@/hooks";
import { useUi } from "@/stores";
import { useLicense, useActivateLicense } from "@/hooks/useLicense";

export function Settings() {
  const { query, setFlag } = useConfig();
  const { dark, toggleDark } = useUi();
  const flags = query.data?.feature_flags ?? {};

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
        <h2 className="font-medium">Appearance</h2>
        <button
          onClick={toggleDark}
          className="mt-3 rounded-md bg-neutral-800 px-3 py-2 text-sm hover:bg-neutral-700"
        >
          {dark ? "Switch to light" : "Switch to dark"}
        </button>
      </section>

      <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
        <h2 className="font-medium">Feature flags</h2>
        <p className="text-sm text-neutral-400">
          Tool toggles that activate optional modules (mirrors sibling FEATURE_FLAGS).
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3">
          {Object.keys(flags).length === 0 && (
            <span className="text-sm text-neutral-500">No flags configured.</span>
          )}
          {Object.entries(flags).map(([k, v]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={v}
                onChange={(e) => setFlag.mutate({ key: k, value: e.target.checked })}
              />
              {k}
            </label>
          ))}
        </div>
      </section>

      <LicensePanel />
    </div>
  );
}

function LicensePanel() {
  const { data: lic, isLoading } = useLicense();
  const activate = useActivateLicense();

  return (
    <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
      <h2 className="font-medium">License & entitlement</h2>
      <p className="text-sm text-neutral-400">
        Entitlement engine gates Pro/Enterprise modules. Activate a key to unlock them.
      </p>
      <div className="mt-3 flex items-center gap-3">
        <span className="text-sm text-neutral-500">Tier:</span>
        <span className="rounded bg-violet-500/20 px-2 py-1 text-sm capitalize text-violet-300">
          {isLoading ? "…" : lic?.tier ?? "free"}
        </span>
        <span className="text-sm text-neutral-500">
          {lic?.active ? "active" : "no key"}
        </span>
      </div>
      <div className="mt-3 flex gap-2">
        <input
          id="license-key"
          placeholder="PRO-ABCD or ENT-ABCD"
          className="flex-1 rounded border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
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
          className="rounded bg-violet-600 px-3 py-2 text-sm font-medium hover:bg-violet-500 disabled:opacity-50"
        >
          {activate.isPending ? "Activating…" : "Activate"}
        </button>
      </div>
    </section>
  );
}
