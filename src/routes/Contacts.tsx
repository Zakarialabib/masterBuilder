import { useMemo, useState } from "react";
import {
  Users,
  Plus,
  Search,
  Pencil,
  Trash2,
  RotateCcw,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";

interface Contact {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
}

const EMPTY_FORM: Omit<Contact, "id"> = {
  name: "",
  email: "",
  phone: "",
  company: "",
};

let counter = 0;
const nextId = () => `c_${Date.now().toString(36)}_${counter++}`;

const SEED: Contact[] = [
  { id: nextId(), name: "Ada Lovelace", email: "ada@analytical.io", phone: "+1 415 555 0142", company: "Analytical Engines" },
  { id: nextId(), name: "Grace Hopper", email: "grace@cobol.dev", phone: "+1 202 555 0177", company: "COBOL Corp" },
];

export function Contacts() {
  const [rows, setRows] = useState<Contact[]>(SEED);
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState<Omit<Contact, "id">>(EMPTY_FORM);
  const [pendingRemove, setPendingRemove] = useState<Contact | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((c) =>
      [c.name, c.email, c.phone, c.company].some((f) => f.toLowerCase().includes(q)),
    );
  }, [rows, query]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (c: Contact) => {
    setEditing(c);
    const { id: _id, ...rest } = c;
    void _id;
    setForm(rest);
    setFormOpen(true);
  };

  const submitForm = () => {
    if (!form.name.trim()) return;
    if (editing) {
      setRows((r) => r.map((c) => (c.id === editing.id ? { ...editing, ...form } : c)));
    } else {
      setRows((r) => [{ id: nextId(), ...form }, ...r]);
    }
    setFormOpen(false);
    setEditing(null);
    setForm(EMPTY_FORM);
  };

  const removeContact = () => {
    if (pendingRemove) {
      setRows((r) => r.filter((c) => c.id !== pendingRemove.id));
      setPendingRemove(null);
    }
  };

  const resetContact = (c: Contact) => {
    setRows((r) =>
      r.map((x) =>
        x.id === c.id
          ? { ...x, email: "", phone: "", company: "" }
          : x,
      ),
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contacts"
        description="Manage your CRM contacts. Search, add, edit, reset or remove records."
        icon={<Users className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{rows.length}</span> contacts
          </span>
        }
        actions={
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Add contact
          </button>
        }
      >
        <div className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, email, phone or company…"
            className="w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
          />
        </div>
      </PageHeader>

      <Card padding="md">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="h-8 w-8" />}
            title={rows.length === 0 ? "No contacts yet — add your first" : "No contacts match your filter"}
            description={
              rows.length === 0
                ? "Start building your CRM by adding a contact."
                : "Try a different search term."
            }
            action={
              rows.length === 0 ? (
                <button
                  onClick={openAdd}
                  className="flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90"
                >
                  <Plus className="h-4 w-4" /> Add contact
                </button>
              ) : (
                <button
                  onClick={() => setQuery("")}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-sm hover:bg-[var(--ring)]"
                >
                  Clear filter
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Email</th>
                  <th className="px-3 py-2 font-medium">Phone</th>
                  <th className="px-3 py-2 font-medium">Company</th>
                  <th className="px-3 py-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--surface-2)]"
                  >
                    <td className="px-3 py-2 font-medium text-[var(--text)]">{c.name}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{c.email}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{c.phone}</td>
                    <td className="px-3 py-2 text-[var(--text-muted)]">{c.company}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => openEdit(c)}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => resetContact(c)}
                          className="rounded p-1.5 text-[var(--text-muted)] hover:bg-[var(--ring)] hover:text-[var(--text)]"
                          title="Reset"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setPendingRemove(c)}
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
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit contact" : "Add contact"}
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
              {editing ? "Save changes" : "Add contact"}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Name">
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="Full name"
            />
          </Field>
          <Field label="Email">
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="name@example.com"
            />
          </Field>
          <Field label="Phone">
            <input
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="+1 555 000 0000"
            />
          </Field>
          <Field label="Company">
            <input
              value={form.company}
              onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
              placeholder="Company name"
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={pendingRemove !== null}
        title="Remove contact?"
        message={`Permanently remove "${pendingRemove?.name ?? ""}" from your contacts?`}
        confirmLabel="Remove"
        onConfirm={removeContact}
        onCancel={() => setPendingRemove(null)}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[var(--text-muted)]">{label}</span>
      {children}
    </label>
  );
}
