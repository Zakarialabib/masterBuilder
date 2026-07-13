import { Plus, Trash2, Table2, PlayCircle, Save } from "lucide-react";
import { useState } from "react";
import type { FieldType, ModelDef, ModelField } from "@/bindings/internal";
import {
  useModels,
  useSaveModel,
  useEnsureModelTable,
  useDeleteModel,
} from "@/hooks/useModels";

const FIELD_TYPES: FieldType[] = [
  "text",
  "integer",
  "real",
  "boolean",
  "blob",
  "reference",
];

export function ModelBuilder() {
  const models = useModels();
  const save = useSaveModel();
  const ensure = useEnsureModelTable();
  const del = useDeleteModel();

  const [id, setId] = useState("");
  const [label, setLabel] = useState("");
  const [suite, setSuite] = useState("business");
  const [fields, setFields] = useState<ModelField[]>([
    { name: "name", type: "text", label: "Name", nullable: false },
  ]);

  const addField = () =>
    setFields((f) => [
      ...f,
      { name: `field_${f.length + 1}`, type: "text", label: `Field ${f.length + 1}`, nullable: true },
    ]);

  const updateField = (i: number, patch: Partial<ModelField>) =>
    setFields((f) => f.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const removeField = (i: number) =>
    setFields((f) => f.filter((_, j) => j !== i));

  const onSave = () => {
    const def: ModelDef = {
      id: id.trim(),
      label: label.trim() || id.trim(),
      description: "",
      fields,
      permissions: { entitlement: null },
      suite,
    };
    save.mutate(def);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Model Builder</h1>
        <p className="text-sm text-neutral-400">
          Define a Model once — it generates the DB table, the auto CRUD form, the
          query/insert API, and a permission hook. The Frappe-Doctype / Strapi
          content-type leap: one definition, four surfaces.
        </p>
      </div>

      <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <input
            placeholder="model id (e.g. contact)"
            value={id}
            onChange={(e) => setId(e.target.value)}
            className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
          />
          <input
            placeholder="label (e.g. Contact)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
          />
        </div>
        <input
          placeholder="suite (business | signage | infrastructure | cross)"
          value={suite}
          onChange={(e) => setSuite(e.target.value)}
          className="w-full rounded border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">Fields</h2>
            <button
              onClick={addField}
              className="flex items-center gap-1 rounded bg-violet-600 px-2 py-1 text-xs hover:bg-violet-500"
            >
              <Plus className="h-3.5 w-3.5" /> Add field
            </button>
          </div>

          {fields.map((f, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded bg-neutral-950/60 p-2">
              <input
                value={f.name}
                onChange={(e) => updateField(i, { name: e.target.value })}
                placeholder="name"
                className="w-32 rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
              />
              <input
                value={f.label}
                onChange={(e) => updateField(i, { label: e.target.value })}
                placeholder="label"
                className="w-32 rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
              />
              <select
                value={f.type}
                onChange={(e) => updateField(i, { type: e.target.value as FieldType })}
                className="rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              {f.type === "reference" && (
                <input
                  value={f.references ?? ""}
                  onChange={(e) => updateField(i, { references: e.target.value || null })}
                  placeholder="references (model id)"
                  className="w-40 rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs"
                />
              )}
              <label className="flex items-center gap-1 text-xs text-neutral-400">
                <input
                  type="checkbox"
                  checked={!f.nullable}
                  onChange={(e) => updateField(i, { nullable: !e.target.checked })}
                />
                required
              </label>
              <button
                onClick={() => removeField(i)}
                className="ml-auto text-neutral-500 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            onClick={onSave}
            disabled={save.isPending}
            className="flex items-center gap-1 rounded bg-emerald-600 px-3 py-1.5 text-sm hover:bg-emerald-500 disabled:opacity-50"
          >
            <Save className="h-4 w-4" /> Save definition
          </button>
          <button
            onClick={() => id && ensure.mutate({ id })}
            disabled={!id || ensure.isPending}
            className="flex items-center gap-1 rounded bg-sky-600 px-3 py-1.5 text-sm hover:bg-sky-500 disabled:opacity-50"
          >
            <PlayCircle className="h-4 w-4" /> Build table
          </button>
        </div>
      </section>

      <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
        <h2 className="mb-2 font-medium">Saved models</h2>
        {models.isLoading ? (
          <p className="text-sm text-neutral-500">Loading…</p>
        ) : (models.data?.length ?? 0) === 0 ? (
          <p className="text-sm text-neutral-500">No models yet — define one above.</p>
        ) : (
          <ul className="space-y-2">
            {models.data!.map((m: ModelDef) => (
              <li
                key={m.id}
                className="flex items-center gap-3 rounded bg-neutral-950/60 p-2"
              >
                <Table2 className="h-4 w-4 text-violet-400" />
                <div className="flex-1">
                  <div className="text-sm font-medium">{m.label}</div>
                  <div className="text-xs text-neutral-500">
                    {m.id} · {m.fields.length} fields · {m.suite}
                  </div>
                </div>
                <button
                  onClick={() => ensure.mutate({ id: m.id })}
                  className="rounded bg-sky-700/60 px-2 py-1 text-xs hover:bg-sky-600"
                >
                  build
                </button>
                <button
                  onClick={() => del.mutate(m.id)}
                  className="text-neutral-500 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
