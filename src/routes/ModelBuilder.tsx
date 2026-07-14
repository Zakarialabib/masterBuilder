import { Plus, Trash2, Table2, PlayCircle, Save, Layers, Sparkles, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { FieldType, ModelDef, ModelField } from "@/bindings/internal";
import {
  useModels,
  useSaveModel,
  useEnsureModelTable,
  useDeleteModel,
} from "@/hooks/useModels";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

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

  const list = models.data ?? [];
  const count = list.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Model Builder"
        description="Define a Model once — it generates the DB table, the auto CRUD form, the query/insert API, and a permission hook. The Frappe-Doctype / Strapi content-type leap: one definition, four surfaces."
        icon={<Layers className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{count}</span> saved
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

      <Card
        padding="md"
        title="Saved models"
        subtitle="Every model is discoverable and editable — open it directly in the Crud Builder."
        actions={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{count}</span>{" "}
            {count === 1 ? "model" : "models"}
          </span>
        }
      >
        {models.isLoading ? (
          <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        ) : count === 0 ? (
          <EmptyState
            icon={<Layers className="h-8 w-8" />}
            title="Create your first model"
            description="Define a model above to generate its DB table, CRUD form, and API. Once saved, it shows up here and links straight into the Crud Builder."
            action={
              <button
                onClick={() => navigate("/crud")}
                className="flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs hover:bg-[var(--ring)]"
              >
                <Table2 className="h-3.5 w-3.5" /> Open Crud Builder
              </button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((m: ModelDef) => (
              <div
                key={m.id}
                className="flex flex-col rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"
              >
                <div className="flex items-start gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[var(--text)]">
                      {m.label}
                    </div>
                    <div className="flex items-center gap-1 truncate text-xs text-[var(--text-muted)]">
                      <Table2 className="h-3 w-3 shrink-0 opacity-70" />
                      <span className="truncate">{m.id}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-1 text-[11px] text-[var(--text-muted)]">
                  <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">
                    {m.fields.length} fields
                  </span>
                  {m.suite && (
                    <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">
                      {m.suite}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2 border-t border-[var(--border)] pt-3">
                  <Link
                    to={`/crud?table=${encodeURIComponent(m.id)}`}
                    className="flex flex-1 items-center justify-center gap-1 rounded bg-[var(--accent)] px-2 py-1.5 text-xs font-medium text-white hover:opacity-90"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" /> Open in Crud Builder
                  </Link>
                  <button
                    onClick={() => ensure.mutate({ id: m.id })}
                    disabled={ensure.isPending}
                    className="rounded bg-sky-700/60 px-2 py-1.5 text-xs hover:bg-sky-600 disabled:opacity-50"
                    aria-label="build table"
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
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
