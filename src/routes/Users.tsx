import { useEffect, useState } from "react";
import { UserCog, Plus, ShieldCheck } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { UserSummary } from "@/bindings/internal";
import { useSession } from "@/stores";
import { notify } from "@/stores/notifications";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";

/**
 * Phase D (bounded multi-tenancy): user directory.
 * Lists users with their tenant/role and lets an admin create users + set
 * tenant/role. All mutations go through rbac:admin-gated IPC; the SDK/DB row
 * scoping is documented as the next step (not silently faked here).
 */
export function Users() {
  const session = useSession((s) => s.session);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [tenant, setTenant] = useState("");
  const [role, setRole] = useState("user");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    ipc
      .userList()
      .then(setUsers)
      .catch((e) => notify.error("Failed to load users", String(e instanceof Error ? e.message : e)))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const create = async () => {
    if (!username || !password) {
      notify.error("Missing fields", "Username and password are required.");
      return;
    }
    setBusy(true);
    try {
      await ipc.userCreate(username, password, tenant || null, role);
      notify.success("User created", `${username} added.`);
      setUsername("");
      setPassword("");
      setTenant("");
      setRole("user");
      load();
    } catch (e) {
      notify.error("Create failed", String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(false);
    }
  };

  const setTenantFor = async (id: string, tenantId: string | null) => {
    try {
      await ipc.userSetTenant(id, tenantId);
      notify.success("Tenant updated", `${id} → ${tenantId ?? "none"}.`);
      load();
    } catch (e) {
      notify.error("Update failed", String(e instanceof Error ? e.message : e));
    }
  };

  const setRoleFor = async (id: string, newRole: string) => {
    try {
      await ipc.userSetRole(id, newRole);
      notify.success("Role updated", `${id} → ${newRole}.`);
      load();
    } catch (e) {
      notify.error("Update failed", String(e instanceof Error ? e.message : e));
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <PageHeader
        title="Users"
        description="Multi-tenant user directory (Phase D)."
        icon={<UserCog className="h-5 w-5" />}
      />

      <Card padding="md">
        <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">Create user</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="username"
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="password"
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
          />
          <input
            value={tenant}
            onChange={(e) => setTenant(e.target.value)}
            placeholder="tenant id (optional)"
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--ring)]"
          >
            <option value="user">user</option>
            <option value="admin">admin</option>
          </select>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={create}
          className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-[var(--accent)] bg-[var(--accent)] px-3 py-1.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Create
        </button>
      </Card>

      <Card padding="md">
        <h3 className="mb-3 text-sm font-semibold text-[var(--text)]">
          Directory ({users.length})
        </h3>
        {loading ? (
          <p className="text-sm text-[var(--text-muted)]">Loading…</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="font-mono text-sm text-[var(--text)]">{u.username}</span>
                {u.role === "admin" && (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium uppercase text-amber-300">
                    <ShieldCheck className="h-3 w-3" /> admin
                  </span>
                )}
                <input
                  defaultValue={u.tenant_id ?? ""}
                  onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v !== (u.tenant_id ?? "")) setTenantFor(u.id, v || null);
                  }}
                  placeholder="tenant id"
                  className="w-32 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--ring)]"
                />
                <select
                  defaultValue={u.role}
                  onChange={(e) => setRoleFor(u.id, e.target.value)}
                  className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--ring)]"
                >
                  <option value="user">user</option>
                  <option value="admin">admin</option>
                </select>
              </div>
            ))}
          </div>
        )}
      </Card>

      {session?.tenant_id && (
        <p className="text-xs text-[var(--text-muted)]">
          Active session tenant: <span className="font-mono">{session.tenant_id}</span>
        </p>
      )}
    </div>
  );
}
