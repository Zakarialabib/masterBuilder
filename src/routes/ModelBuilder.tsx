import { Plus, Trash2, Table2, PlayCircle, Save, Layers, Sparkles } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { FieldType, ModelDef, ModelField } from "@/bindings/internal";
import {
  useModels,
  useSaveModel,
  useEnsureModelTable,
  useDeleteModel,
} from "@/hooks/useModels";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";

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
  const navigate = useNavigate();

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
    <div className="space-y-5">
      <PageHeader
        title="Model Builder"
        description="Define a Model once — it generates the DB table, the auto CRUD form, the query/insert API, and a permission hook. The Frappe-Doctype / Strapi content-type leap: one definition, four surfaces."
        icon={<Layers className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{models.data?.length ?? 0}</span> saved
          </span>
        }
      />

      <Card padding="md">
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
          <Sparkles className="h-4 w-4 text-[var(--accent)]" />
          New model
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input
            placeholder="model id (e.g. contact)"
            value={id}
            onChange={(e) => setId(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
          <input
            placeholder="label (e.g. Contact)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
          />
        </div>
        <input
          placeholder="suite (business | signage | infrastructure | cross)"
          value={suite}
          onChange={(e) => setSuite(e.target.value)}
          className="mt-3 w-full rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
        />

        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text)]">Fields</h2>
            <button
              onClick={addField}
              className="flex items-center gap-1 rounded bg-[var(--accent)] px-2 py-1 text-xs font-medium text-white hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" /> Add field
            </button>
          </div>

          {fields.map((f, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center gap-2 rounded bg-[var(--bg)] p-2"
            >
              <input
                value={f.name}
                onChange={(e) => updateField(i, { name: e.target.value })}
                placeholder="name"
                className="w-32 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
              />
              <input
                value={f.label}
                onChange={(e) => updateField(i, { label: e.target.value })}
                placeholder="label"
                className="w-32 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
              />
              <select
                value={f.type}
                onChange={(e) => updateField(i, { type: e.target.value as FieldType })}
                className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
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
                  className="w-40 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs"
                />
              )}
              <label className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                <input
                  type="checkbox"
                  checked={!f.nullable}
                  onChange={(e) => updateField(i, { nullable: !e.target.checked })}
                />
                required
              </label>
              <button
                onClick={() => removeField(i)}
                className="ml-auto text-[var(--text-muted)] hover:text-red-400"
                aria-label="remove field"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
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
      </Card>

      <Card padding="md">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text)]">Saved models</h2>
        {models.isLoading ? (
          <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        ) : (models.data?.length ?? 0) === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] p-8 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <Layers className="h-5 w-5" />
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              No models yet — define one above, or open the Crud Builder to explore existing tables.
            </p>
            <button
              onClick={() => navigate("/crud")}
              className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs hover:bg-[var(--ring)]"
            >
              Open Crud Builder
            </button>
          </div>
        ) : (
          <ul className="space-y-2">
            {models.data!.map((m: ModelDef) => (
              <li
                key={m.id}
                className="flex items-center gap-3 rounded bg-[var(--bg)] p-2"
              >
                <Table2 className="h-4 w-4 text-violet-400" />
                <div className="flex-1">
                  <div className="text-sm font-medium text-[var(--text)]">{m.label}</div>
                  <div className="text-xs text-[var(--text-muted)]">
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
                  className="text-[var(--text-muted)] hover:text-red-400"
                  aria-label="delete model"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
