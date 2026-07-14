import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, Plus, X, UserPlus, KeyRound, Search, Users } from "lucide-react";
import { ipc } from "@/bindings/internal";
import type { Role } from "@/bindings/internal";
import { notify, useNotify } from "@/stores/notifications";
import { StaggerGroup, StaggerItem } from "@/components/ui/PageTransition";
import { PageHeader } from "@/components/ui/PageHeader";

/// RBAC (phase T, first slice): a small suggested set of entitlement keys.
/// Mirrors `FEATURE_TIERS` in src-tauri/src/licensing/mod.rs. The actual
/// backend accepts arbitrary feature strings; this list just pre-fills the UI.
const SUGGESTED_FEATURES = [
  "tools_ai",
  "rag",
  "vault",
  "deliverability",
  "enterprise_sso",
  "audit_log",
];

export function Roles() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [query, setQuery] = useState("");

  // Create-role form
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");

  // Grant-entitlement draft (per role, by role id)
  const [grantDraft, setGrantDraft] = useState<Record<string, string>>({});

  // Assign-role flow
  const [actorId, setActorId] = useState("");
  const [assignRoleId, setAssignRoleId] = useState<string>("");

  // Actor→roles mapping (client-side; there is no list-actors IPC in slice 1).
  const [actorRoles, setActorRoles] = useState<Record<string, string[]>>({});
  const seededAdminRef = useRef(false);

  // Actors panel — multi-role assignment form
  const [actorFormId, setActorFormId] = useState("");
  const [actorFormRoles, setActorFormRoles] = useState<string[]>([]);

  // Check-access flow
  const [checkActor, setCheckActor] = useState("");
  const [checkFeature, setCheckFeature] = useState<string>(SUGGESTED_FEATURES[0]);
  const [checkResult, setCheckResult] = useState<boolean | null>(null);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await ipc.rbacListRoles();
      setRoles(list);
      // Seed a default "admin" actor if an "admin" role exists. Defensive:
      // only once, never crashes if empty, and the backend assign is best-effort.
      if (!seededAdminRef.current) {
        seededAdminRef.current = true;
        const adminRole = list.find(
          (r) => r.id === "admin" || r.name.toLowerCase() === "admin",
        );
        if (adminRole) {
          setActorRoles((prev) => ({
            ...prev,
            admin: prev.admin ?? [adminRole.id],
          }));
          try {
            await ipc.rbacAssignRole("admin", adminRole.id);
          } catch {
            /* idempotent — ignore if already assigned */
          }
        }
      }
    } catch (e) {
      notify.error("Failed to load roles", String(e instanceof Error ? e.message : e));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  /// Mirror Modules.tsx runInstallFlow: progress -> update -> success/error ->
  /// setTimeout dismiss. Returns the toast id so callers can update inline.
  const runFlow = async (title: string, steps: string[]): Promise<void> => {
    const id = notify.progress(title, steps[0]);
    const n = useNotify.getState();
    try {
      for (let i = 0; i < steps.length; i++) {
        n.update(id, {
          message: steps[i],
          progress: Math.round(((i + 1) / steps.length) * 100),
        });
        await new Promise((r) => setTimeout(r, 250));
      }
      n.update(id, { progress: 100 });
      notify.success(title, "Done");
    } catch (e) {
      notify.error(`${title} failed`, String(e instanceof Error ? e.message : e));
      throw e;
    } finally {
      setTimeout(() => n.dismiss(id), 700);
    }
  };

  const createRole = async () => {
    const id = newId.trim();
    const name = newName.trim();
    if (!id || !name) {
      notify.error("Role id and name are required", "Both fields must be filled.");
      return;
    }
    try {
      await runFlow("Create role", [
        "Validating id…",
        "Provisioning role…",
        "Persisting…",
      ]);
      await ipc.rbacCreateRole(id, name);
      setNewId("");
      setNewName("");
      await refetch();
    } catch {
      /* toast already shown */
    }
  };

  const grantEntitlement = async (role: Role) => {
    const feature = (grantDraft[role.id] ?? "").trim();
    if (!feature) {
      notify.error("Feature required", "Type or pick an entitlement to grant.");
      return;
    }
    if (role.entitlements.includes(feature)) {
      notify.error("Already granted", `${feature} is already on ${role.name}.`);
      return;
    }
    try {
      await runFlow(`Grant ${feature}`, [
        `Adding entitlement to ${role.name}…`,
        "Persisting…",
      ]);
      await ipc.rbacGrantEntitlement(role.id, feature);
      setGrantDraft((d) => ({ ...d, [role.id]: "" }));
      await refetch();
    } catch {
      /* toast already shown */
    }
  };

  const revokeEntitlement = async (role: Role, feature: string) => {
    try {
      await runFlow(`Revoke ${feature}`, [
        `Removing entitlement from ${role.name}…`,
        "Persisting…",
      ]);
      await ipc.rbacRevokeEntitlement(role.id, feature);
      await refetch();
    } catch {
      /* toast already shown */
    }
  };

  const assignRole = async () => {
    const actor = actorId.trim();
    if (!actor) {
      notify.error("Actor id required", "Enter an actor id to assign the role to.");
      return;
    }
    if (!assignRoleId) {
      notify.error("Role required", "Select a role to assign.");
      return;
    }
    try {
      await runFlow("Assign role", [
        `Linking ${actor}…`,
        "Persisting actor→role…",
      ]);
      await ipc.rbacAssignRole(actor, assignRoleId);
      setActorRoles((prev) => {
        const cur = prev[actor] ?? [];
        return {
          ...prev,
          [actor]: cur.includes(assignRoleId) ? cur : [...cur, assignRoleId],
        };
      });
      setActorId("");
      setAssignRoleId("");
    } catch {
      /* toast already shown */
    }
  };

  /// Assign an actor to one or more roles (Actors panel multi-select).
  const assignActorRoles = async () => {
    const actor = actorFormId.trim();
    if (!actor) {
      notify.error("Actor id required", "Enter an actor id to assign roles to.");
      return;
    }
    const selected = actorFormRoles.filter(Boolean);
    if (selected.length === 0) {
      notify.error("Role required", "Select at least one role.");
      return;
    }
    try {
      await runFlow("Assign roles", [
        `Linking ${actor}…`,
        "Persisting actor→roles…",
      ]);
      for (const roleId of selected) {
        await ipc.rbacAssignRole(actor, roleId);
      }
      setActorRoles((prev) => {
        const cur = prev[actor] ?? [];
        const merged = [...cur];
        for (const roleId of selected) {
          if (!merged.includes(roleId)) merged.push(roleId);
        }
        return { ...prev, [actor]: merged };
      });
      setActorFormId("");
      setActorFormRoles([]);
    } catch {
      /* toast already shown */
    }
  };

  /// Revoke a single role from an actor (unassign), tracked client-side.
  const unassignRole = async (actor: string, roleId: string) => {
    try {
      await runFlow("Revoke role", [
        `Unlinking ${roleId} from ${actor}…`,
        "Persisting…",
      ]);
      await ipc.rbacUnassignRole(actor, roleId);
      setActorRoles((prev) => {
        const cur = (prev[actor] ?? []).filter((r) => r !== roleId);
        const next = { ...prev };
        if (cur.length) next[actor] = cur;
        else delete next[actor];
        return next;
      });
    } catch {
      /* toast already shown */
    }
  };

  const checkAccess = async () => {
    const actor = checkActor.trim();
    if (!actor) {
      notify.error("Actor id required", "Enter an actor id to check.");
      return;
    }
    if (!checkFeature) {
      notify.error("Feature required", "Select an entitlement to check.");
      return;
    }
    try {
      const allowed = await ipc.rbacCheck(actor, checkFeature);
      setCheckResult(allowed);
      notify.success(
        allowed ? "Access granted" : "Access denied",
        `${actor} → ${checkFeature}`,
      );
    } catch (e) {
      setCheckResult(null);
      notify.error("Check failed", String(e instanceof Error ? e.message : e));
    }
  };

  const filtered = roles.filter(
    (r) =>
      !query ||
      r.name.toLowerCase().includes(query.toLowerCase()) ||
      r.id.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Roles & Access"
        description="Define named roles as sets of entitlements, then assign them to actors and verify access end-to-end. Entitlements mirror the licensing feature tiers."
        icon={<ShieldCheck className="h-4 w-4" />}
        meta={
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text)]">{roles.length}</span> roles
          </span>
        }
      >
        {/* Create role */}
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[var(--text-muted)]">Role id</label>
            <input
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="editor"
              className="w-36 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[var(--text-muted)]">Name</label>
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Content Editor"
              className="w-44 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
          </div>
          <button
            onClick={() => void createRole()}
            className="flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-medium text-white transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Create role
          </button>
        </div>
      </PageHeader>

      {/* Assign + Check access */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
            <UserPlus className="h-4 w-4 text-sky-300" /> Assign role to actor
          </h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Link an actor id (any string) to a role.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--text-muted)]">Actor id</label>
              <input
                value={actorId}
                onChange={(e) => setActorId(e.target.value)}
                placeholder="user_42"
                className="w-36 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--text-muted)]">Role</label>
              <select
                value={assignRoleId}
                onChange={(e) => setAssignRoleId(e.target.value)}
                className="w-44 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              >
                <option value="">Select a role…</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.id})
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={() => void assignRole()}
              className="flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-sky-500"
            >
              <UserPlus className="h-4 w-4" /> Assign
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
            <KeyRound className="h-4 w-4 text-emerald-300" /> Check access
          </h3>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Prove the check works end-to-end for an actor + feature.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--text-muted)]">Actor id</label>
              <input
                value={checkActor}
                onChange={(e) => setCheckActor(e.target.value)}
                placeholder="user_42"
                className="w-36 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-[var(--text-muted)]">Feature</label>
              <select
                value={checkFeature}
                onChange={(e) => setCheckFeature(e.target.value)}
                className="w-44 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
              >
                {SUGGESTED_FEATURES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={() => void checkAccess()}
              className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-emerald-500"
            >
              <KeyRound className="h-4 w-4" /> Check
            </button>
          </div>
          {checkResult !== null && (
            <div
              className={`mt-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                checkResult
                  ? "bg-emerald-600/15 text-emerald-300"
                  : "bg-rose-600/15 text-rose-300"
              }`}
            >
              {checkResult ? "✓ Allowed" : "✗ Denied"} —{" "}
              <span className="font-normal text-[var(--text-muted)]">
                {checkActor || "—"} → {checkFeature}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Actors — boundary enforcement: who holds which roles */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text)]">
          <Users className="h-4 w-4 text-violet-300" /> Actors
        </h3>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Assign an actor id (any string) to one or more roles. The flat table
          below shows every actor→role link; click a role chip to revoke it.
        </p>

        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[var(--text-muted)]">Actor id</label>
            <input
              value={actorFormId}
              onChange={(e) => setActorFormId(e.target.value)}
              placeholder="alice"
              className="w-36 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-[var(--text-muted)]">Roles</label>
            <select
              multiple
              value={actorFormRoles}
              onChange={(e) =>
                setActorFormRoles(
                  Array.from(e.target.selectedOptions).map((o) => o.value),
                )
              }
              className="h-20 w-44 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)]"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.id})
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => void assignActorRoles()}
            className="flex items-center gap-1.5 rounded-md bg-violet-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-violet-500"
          >
            <Users className="h-4 w-4" /> Assign roles
          </button>
        </div>

        {Object.keys(actorRoles).length === 0 ? (
          <p className="mt-4 text-xs text-[var(--text-muted)]">
            No actors assigned yet.
          </p>
        ) : (
          <div className="mt-4 overflow-hidden rounded-md border border-[var(--border)]">
            <table className="w-full text-left text-sm">
              <thead className="bg-[var(--surface-2)] text-xs uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2 font-medium">Actor</th>
                  <th className="px-3 py-2 font-medium">Roles</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(actorRoles).map(([actor, roleIds]) => (
                  <tr
                    key={actor}
                    className="border-t border-[var(--border)] align-top"
                  >
                    <td className="whitespace-nowrap px-3 py-2 font-medium text-[var(--text)]">
                      {actor}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        {roleIds.length === 0 && (
                          <span className="text-xs text-[var(--text-muted)]">
                            none
                          </span>
                        )}
                        {roleIds.map((roleId) => {
                          const role = roles.find((r) => r.id === roleId);
                          return (
                            <button
                              key={roleId}
                              onClick={() => void unassignRole(actor, roleId)}
                              title={`Click to revoke ${roleId} from ${actor}`}
                              className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text)] transition hover:border-rose-500/60 hover:bg-rose-600/10 hover:text-rose-300"
                            >
                              {role ? `${role.name} (${role.id})` : roleId}
                              <X className="h-3 w-3" />
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5">
        <Search className="h-4 w-4 text-[var(--text-muted)]" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter roles by name or id…"
          className="w-full bg-transparent text-sm text-[var(--text)] outline-none placeholder:text-[var(--text-muted)]"
        />
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      )}

      {!isLoading && roles.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-[var(--text)]">No roles yet</h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--text-muted)]">
            Create your first role above. A role is a named set of entitlements
            you can grant or revoke individually.
          </p>
        </div>
      )}

      {!isLoading && roles.length > 0 && filtered.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm text-[var(--text-muted)]">
            No roles match <span className="font-medium text-[var(--text)]">"{query}"</span>.
          </p>
          <button
            onClick={() => setQuery("")}
            className="mt-3 text-xs text-[var(--accent)] hover:underline"
          >
            Clear filter
          </button>
        </div>
      )}

      <StaggerGroup>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence>
            {filtered.map((role) => (
              <StaggerItem key={role.id} layout>
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 18, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  whileHover={{ y: -4 }}
                  className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xl shadow-black/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text)]">
                        {role.name}
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {role.id}
                      </div>
                    </div>
                    <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wide bg-violet-500/15 text-violet-300">
                      role
                    </span>
                  </div>

                  {/* Entitlements */}
                  <div className="mt-3 flex-1">
                    <div className="text-xs text-[var(--text-muted)]">Entitlements</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {role.entitlements.length === 0 && (
                        <span className="text-xs text-[var(--text-muted)]">
                          none yet
                        </span>
                      )}
                      {role.entitlements.map((feature) => (
                        <button
                          key={feature}
                          onClick={() => void revokeEntitlement(role, feature)}
                          title={`Click to revoke ${feature}`}
                          className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text)] transition hover:border-rose-500/60 hover:bg-rose-600/10 hover:text-rose-300"
                        >
                          {feature}
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Grant entitlement */}
                  <div className="mt-4 flex items-end gap-2">
                    <select
                      value={grantDraft[role.id] ?? ""}
                      onChange={(e) =>
                        setGrantDraft((d) => ({ ...d, [role.id]: e.target.value }))
                      }
                      className="w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                    >
                      <option value="">Grant entitlement…</option>
                      {SUGGESTED_FEATURES.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => void grantEntitlement(role)}
                      className="flex shrink-0 items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-white transition hover:opacity-90"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                </motion.div>
              </StaggerItem>
            ))}
          </AnimatePresence>
        </div>
      </StaggerGroup>
    </div>
  );
}
