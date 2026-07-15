import { useMemo, useState } from "react";
import {
  FileText,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ModuleRecordForm } from "@/components/data/ModuleRecordForm";
import { notify } from "@/stores/notifications";
import type { FieldSchema } from "@/components/data/validation";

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
let numberSeq = 1001;

const SEED: Invoice[] = [
  {
    id: nextId(),
    number: "INV-1001",
    client: "Analytical Engines",
    date: "2026-07-01",
    status: "sent",
    items: [
      { id: `li_${counter++}`, description: "Consulting", qty: 10, price: 120 },
      { id: `li_${counter++}`, description: "Hosting", qty: 1, price: 400 },
    ],
  },
  {
    id: nextId(),
    number: "INV-1002",
    client: "COBOL Corp",
    date: "2026-06-15",
    status: "paid",
    items: [{ id: `li_${counter++}`, description: "License", qty: 2, price: 350 }],
  },
];

const lineTotal = (li: LineItem) => li.qty * li.price;
const invoiceTotal = (inv: Invoice) => inv.items.reduce((s, it) => s + lineTotal(it), 0);

// Schema-driven form: validation is derived from the field definition
// (client + date + status are required). Shared by every module page.
const INVOICE_FIELDS: FieldSchema[] = [
  { name: "client", label: "Client", type: "text", nullable: false, placeholder: "Client name" },
  { name: "date", label: "Date", type: "date", nullable: false },
  {
    name: "status",
    label: "Status",
    type: "select",
    nullable: false,
    options: [
      { value: "draft", label: "Draft" },
      { value: "sent", label: "Sent" },
      { value: "paid", label: "Paid" },
      { value: "overdue", label: "Overdue" },
    ],
  },
  {
    name: "items",
    label: "Line items",
    type: "repeatable",
    nullable: false,
    min: 1,
    fields: [
      { name: "description", label: "Description", type: "text", nullable: false, placeholder: "Item description" },
      { name: "qty", label: "Qty", type: "number", nullable: false, validation: { min: 1 } },
      { name: "price", label: "Unit price", type: "number", nullable: false, validation: { min: 0 } },
    ],
  },
];

export function Invoices() {
  const [rows, setRows] = useState<Invoice[]>(SEED);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [pendingRemove, setPendingRemove] = useState<Invoice | null>(null);

  const totals = useMemo(
    () => rows.reduce((s, i) => s + invoiceTotal(i), 0),
    [rows],
  );

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (inv: Invoice) => {
    setEditing(inv);
    setFormOpen(true);
  };

  const handleSubmit = async (values: Record<string, unknown>) => {
    const record = values as Omit<Invoice, "id" | "number" | "items">;
    const rawItems = (values.items as Array<{ description: string; qty: number; price: number }>) ?? [];
    const items: LineItem[] = rawItems.map((li) => ({
      id: `li_${counter++}`,
      description: li.description,
      qty: li.qty,
      price: li.price,
    }));
    try {
      if (editing) {
        setRows((r) =>
          r.map((i) => (i.id === editing.id ? { ...editing, ...record, items } : i)),
        );
        notify.success("Invoice updated", record.client);
      } else {
        const num = `INV-${numberSeq++}`;
        setRows((r) => [{ id: nextId(), number: num, items, ...record }, ...r]);
        notify.success("Invoice added", record.client);
      }
      setFormOpen(false);
      setEditing(null);
    } catch (e) {
      notify.error("Could not save invoice", String(e));
      throw e; // surface in the form banner
    }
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

      <ModuleRecordForm
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        title={editing ? "Edit invoice" : "Add invoice"}
        fields={INVOICE_FIELDS}
        initial={editing ? { client: editing.client, date: editing.date, status: editing.status, items: editing.items } : undefined}
        onSubmit={handleSubmit}
        submitLabel={editing ? "Save changes" : "Add invoice"}
      />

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
