import { useConfig } from "@/hooks";
import { useUi } from "@/stores";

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
    </div>
  );
}
