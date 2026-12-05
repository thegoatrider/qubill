"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail, Shield, Trash2, UserPlus, Users } from "lucide-react";
import type { OrgRole, StaffInvitation } from "@/lib/types";

export interface StaffMemberRow {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  role: OrgRole;
  status: "active" | "invited" | "disabled";
  createdAt: string;
}

interface StaffManagerProps {
  organizationId: string;
  currentUserId: string;
  canManage: boolean;
  members: StaffMemberRow[];
  invitations: StaffInvitation[];
}

const ROLE_DESCRIPTIONS: Record<Exclude<OrgRole, "owner">, string> = {
  admin: "Full settings, billing, outlets, and staff access",
  manager: "POS, KDS, outlets, daily reports & menu operations",
  cashier: "POS Only — billing, KOTs, receipts & shift closing",
  kitchen: "KDS Only — Kitchen Display System & order prep queue",
  staff: "Basic counter & order-taking access",
};

export function StaffManager({
  organizationId,
  currentUserId,
  canManage,
  members,
  invitations,
}: StaffManagerProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Exclude<OrgRole, "owner">>("cashier");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleAddStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);

    try {
      const res = await fetch("/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          fullName,
          email,
          role,
          password: password.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not add staff member.");
        return;
      }

      setFullName("");
      setEmail("");
      setPassword("");
      setNotice(
        data.mode === "attached"
          ? "Staff member added with immediate Qubilling access."
          : "Invitation sent! Once they sign up with that email, they will automatically join your restaurant."
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(
    memberId: string,
    newRole: Exclude<OrgRole, "owner">
  ) {
    setError(null);
    setNotice(null);
    setRowBusyId(memberId);
    try {
      const res = await fetch(`/api/staff/${memberId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId, role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update role.");
        return;
      }
      setNotice("Staff role updated.");
      router.refresh();
    } finally {
      setRowBusyId(null);
    }
  }

  async function handleRemove(id: string, kind: "member" | "invite") {
    setError(null);
    setNotice(null);
    setRowBusyId(id);
    try {
      const res = await fetch(
        `/api/staff/${id}?organizationId=${encodeURIComponent(organizationId)}&kind=${kind}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to remove.");
        return;
      }
      setNotice(kind === "invite" ? "Invitation revoked." : "Staff member removed.");
      router.refresh();
    } finally {
      setRowBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Role Overview */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(
          Object.entries(ROLE_DESCRIPTIONS) as [
            Exclude<OrgRole, "owner">,
            string,
          ][]
        ).map(([r, desc]) => (
          <div
            key={r}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <p className="text-xs font-bold uppercase tracking-wide text-slate-900">
                {r}
              </p>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              {desc}
            </p>
          </div>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      {/* Add / Invite Staff Form */}
      {canManage ? (
        <form
          onSubmit={handleAddStaff}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Add or Invite Staff Member
              </h2>
              <p className="text-xs text-slate-500">
                Set a temporary password for instant POS login, or leave it
                blank to send an email invite.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Full name *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aman Verma"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Email address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cashier@yourrestaurant.in"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Role *
              </label>
              <select
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as Exclude<OrgRole, "owner">)
                }
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="cashier">Cashier (POS Only)</option>
                <option value="kitchen">Kitchen (KDS Only)</option>
                <option value="manager">Manager</option>
                <option value="staff">Staff</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Temp password{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars for instant login"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            <span>{password.trim() ? "Create Staff Login" : "Send Invite"}</span>
          </button>
        </form>
      ) : null}

      {/* Active Team Members */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-slate-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">
            Team Members ({members.length})
          </h2>
        </div>

        <div className="mt-4 divide-y divide-slate-100">
          {members.map((m) => {
            const isOwner = m.role === "owner";
            const isSelf = m.userId === currentUserId;
            return (
              <div
                key={m.userId}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {m.fullName || m.email || "Team Member"}
                    </p>
                    {isSelf ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        You
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-500">
                    {m.email}
                    {m.phone ? ` · ${m.phone}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {isOwner || !canManage ? (
                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold capitalize text-emerald-800">
                      {m.role}
                    </span>
                  ) : (
                    <>
                      <select
                        value={m.role}
                        disabled={rowBusyId === m.userId}
                        onChange={(e) =>
                          handleRoleChange(
                            m.userId,
                            e.target.value as Exclude<OrgRole, "owner">
                          )
                        }
                        className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold capitalize"
                      >
                        <option value="admin">Admin</option>
                        <option value="manager">Manager</option>
                        <option value="cashier">Cashier (POS Only)</option>
                        <option value="kitchen">Kitchen (KDS Only)</option>
                        <option value="staff">Staff</option>
                      </select>

                      <button
                        type="button"
                        disabled={rowBusyId === m.userId}
                        onClick={() => handleRemove(m.userId, "member")}
                        aria-label={`Remove ${m.fullName || m.email}`}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pending Invitations */}
      {invitations.length > 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Pending Invitations ({invitations.length})
            </h2>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {inv.full_name || inv.email}
                  </p>
                  <p className="text-xs text-slate-500">
                    {inv.email} · Role:{" "}
                    <strong className="capitalize">{inv.role}</strong>
                  </p>
                </div>

                {canManage ? (
                  <button
                    type="button"
                    disabled={rowBusyId === inv.id}
                    onClick={() => handleRemove(inv.id, "invite")}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:border-red-200 hover:text-red-700"
                  >
                    <span>Revoke Invite</span>
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
