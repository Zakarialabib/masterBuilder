import { useMemo, useState } from "react";
import {
  FileText,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Trash,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";

type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

interface LineItem {
  id: string;
  description: string;
  qty: number;
  price: number;
}

interface Invoice {
  id: string;
  number: string;
  client: string;
  date: string;
  status: InvoiceStatus;
  items: LineItem[];
}

const STATUS_COLORS: Record<InvoiceStatus, string> = {
  draft: "bg-neutral-500/20 text-neutral-300",
  sent: "bg-sky-500/20 text-sky-300",
  paid: "bg-emerald-500/20 text-emerald-300",
  overdue: "bg-rose-500/20 text-rose-300",
};

let counter = 0;
const nextId = () => `inv_${Date.now().toString(36)}_${counter++}`;
const nextItemId = () => `li_${Date.now().toString(36)}_${counter++}`;
let numberSeq = 1001;

const SEED: Invoice[] = [
  {
    id: nextId(),
    number: "INV-1001",
    client: "Analytical Engines",
    date: "2026-07-01",
    status: "sent",
    items: [
      { id: nextItemId(), description: "Consulting", qty: 10, price: 120 },
      { id: nextItemId(), description: "Hosting", qty: 1, price: 400 },
    ],
  },
  {
    id: nextId(),
    number: "INV-1002",
    client: "COBOL Corp",
    date: "2026-06-15",
    status: "paid",
    items: [{ id: nextItemId(), description: "License", qty: 2, price: 350 }],
  },
];

const todayISO = () => new Date().toISOString().slice(0, 10);

const lineTotal = (li: LineItem) => li.qty * li.price;
const invoiceTotal = (inv: Invoice) => inv.items.reduce((s, it) => s + lineTotal(it), 0);

interface FormState {
  client: string;
  date: string;
  status: InvoiceStatus;
  items: LineItem[];
}

const emptyForm: FormState = {
  client: "",
  date: todayISO(),
  status: "draft",
  items: [{ id: nextItemId(), description: "", qty: 1, price: 0 }],
};

export function Invoices() {
  const [rows, setRows] = useState<Invoice[]>(SEED);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [pendingRemove, setPendingRemove] = useState<Invoice | null>(null);

  const totals = useMemo(
    () => rows.reduce((s, i) => s + invoiceTotal(i), 0),
    [rows],
  );

  const openAdd = () => {
    setEditing(null);
    const fresh: FormState = {
      client: "",
      date: todayISO(),
      status: "draft",
      items: [{ id: nextItemId(), description: "", qty: 1, price: 0 }],
    };
    setForm(fresh);
    setFormOpen(true);
  };

  const openEdit = (inv: Invoice) => {
    setEditing(inv);
    setForm({
      client: inv.client,
      date: inv.date,
      status: inv.status,
      items: inv.items.map((it) => ({ ...it })),
    });
    setFormOpen(true);
  };

  const submitForm = () => {
    if (!form.client.trim()) return;
    const cleanedItems = form.items.filter((i) => i.description.trim());
    if (editing) {
      setRows((r) =>
        r.map((i) =>
          i.id === editing.id
            ? { ...editing, client: form.client, date: form.date, status: form.status, items: cleanedItems }
            : i,
        ),
      );
    } else {
      const num = `INV-${numberSeq++}`;
      setRows((r) => [
        {
          id: nextId(),
          number: num,
          client: form.client,
          date: form.date,
          status: form.status,
          items: cleanedItems,
        },
        ...r,
      ]);
    }
    setFormOpen(false);
    setEditing(null);
  };

  const removeInvoice = () => {
    if (pendingRemove) {
      setRows((r) => r.filter((i) => i.id !== pendingRemove.id));
      setPendingRemove(null);
    }
  };

  const resetInvoice = (inv: Invoice) => {
    setRows((r) =>
      r.map((i) => (i.id === inv.id ? { ...i, status: "draft" } : i)),
    );
  };

  const addLineItem = () =>
    setForm((f) => ({
      ...f,
      items: [...f.items, { id: nextItemId(), description: "", qty: 1, price: 0 }],
    }));

  const updateLineItem = (id: string, patch: Partial<LineItem>) =>
    setForm((f) => ({
      ...f,
      items: f.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));

  const removeLineItem = (id: string) =>
    setForm((f) => ({ ...f, items: f.items.filter((it) => it.id !== id) }));

  const formTotal = form.items.reduce((s, it) => s + lineTotal(it), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Invoices"
        description="Generate and track invoices with dynamic line items and status badges."
        icon={<FileText className="h-4 w-4" />}
        meta={
          <>
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
              <span className="font-medium text-[var(--text)]">{rows.length}</span> invoices
            </span>
            <span className="rounded-md bg-[var(--accent-soft)] px-2 py-1 text-xs font-medium text-[var(--accent)]">
              Total ${totals.toFixed(2)}
            </span>
          </>
        }
        actions={
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Add invoice
          </button>
        }
      />

      {rows.length === 0 ? (
        <Card padding="lg">
          <EmptyState
            icon={<FileText className="h-8 w-8" />}
            title="Create your first invoice"
            description="Invoices track billable line items and payment status."
            action={
              <button
                onClick={openAdd}
                className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
              >
                <Plus className="h-4 w-4" /> Add invoice
              </button>
            }
          />
        </Card>
      ) : (
        <Card padding="md">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-3 py-2 font-medium">Number</th>
                  <th className="px-3 py-2 font-medium">Client</th>
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Amount</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((inv) => (
                  <tr
                    key={inv.id}
                    className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                  >
                    <td className="px-3 py-2 font-medium text-[var(--text)]">{inv.number}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{inv.client}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{inv.date}</td>
                    <td className="px-3 py-2 text-[var(--text)]">
                      ${invoiceTotal(inv).toFixed(2)}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${STATUS_COLORS[inv.status]}`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEdit(inv)}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => resetInvoice(inv)}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                          title="Reset to draft"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setPendingRemove(inv)}
                          className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10"
                          title="Remove"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit invoice" : "Add invoice"}
        footer={
          <>
            <button
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm font-medium text-[var(--text)] hover:opacity-90"
            >
              Cancel
            </button>
            <button
              onClick={submitForm}
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
            >
              {editing ? "Save changes" : "Add invoice"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Client</span>
              <input
                value={form.client}
                onChange={(e) => setForm((f) => ({ ...f, client: e.target.value }))}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
                placeholder="Client name"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Date</span>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">Status</span>
            <select
              value={form.status}
              onChange={(e) =>
                setForm((f) => ({ ...f, status: e.target.value as InvoiceStatus }))
              }
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
            >
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="paid">Paid</option>
              <option value="overdue">Overdue</option>
            </select>
          </label>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--text-muted)]">Line items</span>
              <button
                type="button"
                onClick={addLineItem}
                className="flex items-center gap-1 text-xs text-[var(--accent)] hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add row
              </button>
            </div>
            <div className="space-y-2">
              {form.items.map((it) => (
                <div key={it.id} className="flex items-center gap-2">
                  <input
                    value={it.description}
                    onChange={(e) => updateLineItem(it.id, { description: e.target.value })}
                    placeholder="Description"
                    className="flex-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
                  />
                  <input
                    type="number"
                    min={0}
                    value={it.qty}
                    onChange={(e) => updateLineItem(it.id, { qty: Number(e.target.value) })}
                    className="w-16 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
                    title="Qty"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={it.price}
                    onChange={(e) => updateLineItem(it.id, { price: Number(e.target.value) })}
                    className="w-20 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
                    title="Price"
                  />
                  <span className="w-20 text-right text-sm text-[var(--text-muted)]">
                    ${lineTotal(it).toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLineItem(it.id)}
                    className="rounded p-1.5 text-rose-400 hover:bg-rose-500/10"
                    title="Remove row"
                  >
                    <Trash className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-end border-t border-[var(--border)] pt-2 text-sm font-semibold text-[var(--text)]">
              Total: ${formTotal.toFixed(2)}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove invoice?"
        message={`Permanently remove "${pendingRemove?.number ?? ""}"?`}
        confirmLabel="Remove"
        onConfirm={removeInvoice}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}
