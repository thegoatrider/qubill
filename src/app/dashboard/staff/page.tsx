import type { Metadata } from "next";
import {
  StaffManager,
  type StaffMemberRow,
} from "@/components/dashboard/StaffManager";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { createClient } from "@/lib/supabase/server";
import type { OrgRole, StaffInvitation } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff & Role Access",
};

export default async function StaffPage() {
  const ctx = await loadDashboardContext();

  if (!ctx.organization) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Staff &amp; Roles</h1>
        <p className="text-sm text-slate-600">Organization not found.</p>
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: memberRows }, { data: inviteRows }] = await Promise.all([
    supabase
      .from("organization_members")
      .select("user_id, role, status, created_at")
      .eq("organization_id", ctx.organization.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("staff_invitations")
      .select("*")
      .eq("organization_id", ctx.organization.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  ]);

  const userIds = (memberRows ?? []).map((m) => m.user_id);
  const { data: profiles } =
    userIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name, email, phone")
          .in("id", userIds)
      : { data: [] };

  const profileById = new Map(
    (profiles ?? []).map((p) => [p.id, p])
  );

  const members: StaffMemberRow[] = (memberRows ?? []).map((m) => {
    const p = profileById.get(m.user_id);
    return {
      userId: m.user_id,
      fullName: p?.full_name ?? "",
      email: p?.email ?? "",
      phone: p?.phone ?? "",
      role: m.role as OrgRole,
      status: m.status as "active" | "invited" | "disabled",
      createdAt: m.created_at,
    };
  });

  const currentMember = members.find((m) => m.userId === ctx.userId);
  const canManage =
    currentMember?.role === "owner" || currentMember?.role === "admin";

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Team &amp; Permissions
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Role-Based Staff Access
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Add cashiers, managers, and admins for {ctx.organization.name}. Staff
          sign into Qubilling with their own email and password.
        </p>
      </div>

      <StaffManager
        organizationId={ctx.organization.id}
        currentUserId={ctx.userId}
        canManage={canManage}
        members={members}
        invitations={(inviteRows as StaffInvitation[] | null) ?? []}
      />
    </div>
  );
}
