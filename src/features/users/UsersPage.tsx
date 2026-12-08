"use client";

import { useState } from "react";
import {
  Users,
  UserPlus,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Shield,
  Lock,
  UserX,
  UserCheck,
  X,
} from "lucide-react";
import { useUsersList, useUsersCreate, useUsersUpdate } from "@/api/generated/users/users";
import { useMe } from "@/auth/AuthProvider";
import { roleAtLeast, type Role } from "@/auth/roles";
import { RequireRole } from "@/auth/RequireRole";
import { PageHeader, Card, Table, Badge, Mono, Segmented } from "@/components/ui";
import { ApiError } from "@/api/http";
import { fmtLocalTime, siteZoneLabel } from "@/lib/time";
import { useQueryClient } from "@tanstack/react-query";
import type { UserDto } from "@/api/generated/magniVisionAPI.schemas";
import { SettingsTabs } from "@/components/client";

export function UsersPage() {
  const queryClient = useQueryClient();
  const { me } = useMe();
  const isSuperadmin = roleAtLeast(me?.role ?? "USER", "SUPERADMIN");

  const usersQuery = useUsersList();

  // Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<Role>("USER");
  const [createFieldError, setCreateFieldError] = useState<Record<string, string>>({});
  const [createGeneralError, setCreateGeneralError] = useState<string | null>(null);

  // Edit Modal state
  const [editingUser, setEditingUser] = useState<UserDto | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<Role>("USER");
  const [editActive, setEditActive] = useState(true);
  const [editPassword, setEditPassword] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const createMutation = useUsersCreate({
    mutation: {
      onSuccess: () => {
        setCreateOpen(false);
        setNewUsername("");
        setNewName("");
        setNewPassword("");
        setNewRole("USER");
        setCreateFieldError({});
        setCreateGeneralError(null);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/users`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          if (err.code === "USERNAME_TAKEN" || err.statusCode === 409) {
            setCreateFieldError({ username: "Another account already uses this username." });
          } else if (err.errors && err.errors.length > 0) {
            const errs: Record<string, string> = {};
            for (const item of err.errors) {
              const key = item.path.replace(/^\//, "");
              errs[key] = item.message;
            }
            setCreateFieldError(errs);
            setCreateGeneralError(err.message || "Some fields are not valid.");
          } else {
            setCreateGeneralError(err.message || "Could not create the account.");
          }
        } else {
          setCreateGeneralError("Something went wrong while creating the account.");
        }
      },
    },
  });

  const updateMutation = useUsersUpdate({
    mutation: {
      onSuccess: () => {
        setEditingUser(null);
        setEditError(null);
        queryClient.invalidateQueries({ queryKey: [`/api/v1/users`] });
      },
      onError: (err) => {
        if (err instanceof ApiError) {
          if (err.code === "LAST_SUPERADMIN" || err.statusCode === 409) {
            setEditError(err.message || "You can't deactivate or demote the last superadmin.");
          } else {
            setEditError(err.message || "Could not update the account.");
          }
        } else {
          setEditError("Something went wrong while updating the account.");
        }
      },
    },
  });

  const handleOpenEdit = (u: UserDto) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditRole(u.role);
    setEditActive(u.active);
    setEditPassword("");
    setEditError(null);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setCreateFieldError({});
    setCreateGeneralError(null);

    if (newPassword.length < 10) {
      setCreateFieldError({ password: "The password needs at least 10 characters." });
      return;
    }

    createMutation.mutate({
      data: {
        username: newUsername.trim(),
        name: newName.trim(),
        password: newPassword,
        role: newRole,
      },
    });
  };

  const handleUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    if (editPassword && editPassword.length < 10) {
      setEditError("The new password needs at least 10 characters.");
      return;
    }

    updateMutation.mutate({
      id: editingUser.id,
      data: {
        name: editName.trim(),
        role: editRole,
        active: editActive,
        password: editPassword ? editPassword : undefined,
      },
    });
  };

  const allUsers = usersQuery.data ?? [];
  // Role tabs and "Show inactive accounts", as in the mockup (filters only; nothing is stored).
  const [roleTab, setRoleTab] = useState<"ALL" | Role>("ALL");
  const [showInactive, setShowInactive] = useState(true);
  const byStatus = allUsers.filter((u) => showInactive || u.active);
  const users = byStatus.filter((u) => roleTab === "ALL" || u.role === roleTab);
  const roleCount = (r: Role) => byStatus.filter((u) => u.role === r).length;

  return (
    <RequireRole min="MANAGER">
      <SettingsTabs />
      <PageHeader
        title="People"
        subtitle="Control who can sign in and what they can change."
      >
        <button
          type="button"
          onClick={() => {
            setCreateOpen(true);
            setCreateFieldError({});
            setCreateGeneralError(null);
          }}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition-colors hover:bg-accent-hover"
        >
          <UserPlus className="size-4" />
          Add person
        </button>
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Role"
          value={roleTab}
          onChange={setRoleTab}
          options={[
            { value: "ALL", label: `All ${byStatus.length}` },
            { value: "USER", label: `Operator ${roleCount("USER")}` },
            { value: "MANAGER", label: `Manager ${roleCount("MANAGER")}` },
            { value: "SUPERADMIN", label: `Superadmin ${roleCount("SUPERADMIN")}` },
          ]}
        />
        <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-extrabold text-ink">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="size-[18px] accent-[#6E56CF]" />
          Show inactive accounts
        </label>
      </div>

      <Card
        title={`People (${users.length})`}
        subtitle="Managers can manage USER and MANAGER accounts; only a superadmin can manage SUPERADMIN accounts"
      >
        <Table
          head={["Username and ID", "Full name", "Role", "Status", "Created", "Actions"]}
          rows={users.map((u) => [
            <div key="username" className="flex flex-col">
              <span className="font-extrabold text-forest">{u.username}</span>
              <span className="text-[11px] text-muted">
                <Mono>{u.id}</Mono>
              </span>
            </div>,

            <span key="name" className="text-xs font-bold text-ink">
              {u.name}
            </span>,

            <div key="role" className="flex items-center gap-1.5">
              {u.role === "SUPERADMIN" ? (
                <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-extrabold text-purple-800">
                  SUPERADMIN
                </span>
              ) : u.role === "MANAGER" ? (
                <span className="rounded-full bg-forest/15 px-2.5 py-0.5 text-xs font-extrabold text-forest">
                  MANAGER
                </span>
              ) : (
                <span className="rounded-full bg-off-bg px-2.5 py-0.5 text-xs font-bold text-muted">
                  USER
                </span>
              )}
            </div>,

            <div key="status">
              {u.active ? (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-good">
                  <UserCheck className="size-3.5" /> Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-muted">
                  <UserX className="size-3.5" /> Inactive
                </span>
              )}
            </div>,

            <span key="created" className="text-xs text-muted">
              {fmtLocalTime(u.createdAt)} {siteZoneLabel()}
            </span>,

            <div key="actions" className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenEdit(u)}
                className="inline-flex items-center gap-1 min-h-10 rounded-xl border border-ink/10 bg-white px-3 py-1.5 text-sm font-semibold text-ink-2 transition hover:border-violet-200 hover:bg-violet-50"
              >
                <Edit2 className="size-3.5" />
                <span>Edit</span>
              </button>
            </div>,
          ])}
          empty={
            usersQuery.isLoading
              ? "Loading users…"
              : users.length === 0
              ? "No user accounts yet."
              : undefined
          }
        />
      </Card>

      {/* Create User Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="size-5 text-forest" />
                <h3 className="text-base font-extrabold text-ink">Add person</h3>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>

            {createGeneralError && (
              <div role="alert" className="mt-4 rounded-xl border border-crit/25 bg-crit-bg p-3 text-xs font-bold text-crit-ink">
                {createGeneralError}
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Username <span className="text-crit">*</span>
                </label>
                <input
                  type="text"
                  required
                  pattern="^[a-z0-9._-]{3,32}$"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                  placeholder="e.g. alex.lee"
                  className="mt-1 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
                {createFieldError["username"] && (
                  <p className="mt-1 text-[11px] font-bold text-crit">{createFieldError["username"]}</p>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Full name <span className="text-crit">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Alex Lee"
                  className="mt-1 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
                {createFieldError["name"] && (
                  <p className="mt-1 text-[11px] font-bold text-crit">{createFieldError["name"]}</p>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Initial password <span className="text-crit">*</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  maxLength={72}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 10 characters"
                  className="mt-1 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-mono font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
                {createFieldError["password"] && (
                  <p className="mt-1 text-[11px] font-bold text-crit">{createFieldError["password"]}</p>
                )}
              </div>

              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Role <span className="text-crit">*</span>
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as Role)}
                  className="mt-1 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                >
                  <option value="USER">USER (operator, views dashboards)</option>
                  <option value="MANAGER">MANAGER (supervisor, sets cameras and thresholds)</option>
                  {isSuperadmin && (
                    <option value="SUPERADMIN">SUPERADMIN (full system administrator)</option>
                  )}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
                >
                  {createMutation.isPending ? "Saving…" : "Create account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(27,26,46,0.35)] p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/80 bg-white p-6 shadow-[0_24px_60px_rgba(27,26,46,0.22)]">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <Edit2 className="size-5 text-forest" />
                <h3 className="text-base font-extrabold text-ink">Edit account: {editingUser.username}</h3>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="text-muted hover:text-ink">
                <X className="size-5" />
              </button>
            </div>

            {editError && (
              <div role="alert" className="mt-4 rounded-xl border border-crit/25 bg-crit-bg p-3 text-xs font-bold text-crit-ink">
                {editError}
              </div>
            )}

            <form onSubmit={handleUpdateSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>

              <div>
                <label className="block text-[13px] font-extrabold text-ink">
                  Access role
                </label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as Role)}
                  className="mt-1 w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                >
                  <option value="USER">USER</option>
                  <option value="MANAGER">MANAGER</option>
                  {isSuperadmin && <option value="SUPERADMIN">SUPERADMIN</option>}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="user-active-edit"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="size-4 rounded border-line text-forest focus:ring-accent/30"
                />
                <label htmlFor="user-active-edit" className="text-xs font-bold text-ink cursor-pointer">
                  Account active (can sign in)
                </label>
              </div>

              <div className="border-t border-line/60 pt-3">
                <label className="block text-[13px] font-extrabold text-ink">
                  Change password (optional)
                </label>
                <p className="text-[11px] text-muted mb-1">Leave empty to keep the current password</p>
                <input
                  type="password"
                  minLength={10}
                  maxLength={72}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="New password (at least 10 characters)"
                  className="w-full min-h-11 rounded-xl border border-ink/10 bg-white px-3.5 py-2 text-sm font-mono font-semibold text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="min-h-11 rounded-xl border border-ink/10 bg-white/[0.72] px-[18px] text-sm font-extrabold text-ink transition hover:bg-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="min-h-11 rounded-xl bg-accent px-[18px] text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(110,86,207,0.32)] transition hover:bg-accent-hover disabled:opacity-50"
                >
                  {updateMutation.isPending ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </RequireRole>
  );
}
