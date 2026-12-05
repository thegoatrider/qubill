import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrgRole } from "@/lib/types";

const ALLOWED_STAFF_ROLES: Exclude<OrgRole, "owner">[] = [
  "admin",
  "manager",
  "cashier",
  "kitchen",
  "staff",
];

interface UpdateStaffBody {
  organizationId?: string;
  role?: Exclude<OrgRole, "owner">;
  status?: "active" | "disabled";
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { memberId } = await context.params;
  let body: UpdateStaffBody;
  try {
    body = (await request.json()) as UpdateStaffBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId = body.organizationId?.trim();
  if (!organizationId) {
    return NextResponse.json(
      { error: "organizationId is required." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createAdminClient();
    const { data: target } = await admin
      .from("organization_members")
      .select("role, user_id")
      .eq("organization_id", organizationId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (target.role === "owner") {
      return NextResponse.json(
        { error: "The primary organization owner cannot be modified." },
        { status: 400 }
      );
    }

    const updates: Record<string, string> = {};
    if (body.role && ALLOWED_STAFF_ROLES.includes(body.role)) {
      updates.role = body.role;
    }
    if (body.status && ["active", "disabled"].includes(body.status)) {
      updates.status = body.status;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid updates provided." },
        { status: 400 }
      );
    }

    const { error } = await admin
      .from("organization_members")
      .update(updates)
      .eq("organization_id", organizationId)
      .eq("user_id", memberId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "staff.member_updated",
      resourceType: "organization_member",
      resourceId: memberId,
      metadata: updates,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update staff" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ memberId: string }> }
) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { memberId } = await context.params;
  const { searchParams } = new URL(request.url);
  const organizationId = searchParams.get("organizationId")?.trim();
  const kind = searchParams.get("kind") || "member";

  if (!organizationId) {
    return NextResponse.json(
      { error: "organizationId is required." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createAdminClient();

    if (kind === "invite") {
      await admin
        .from("staff_invitations")
        .delete()
        .eq("id", memberId)
        .eq("organization_id", organizationId);

      return NextResponse.json({ ok: true });
    }

    const { data: target } = await admin
      .from("organization_members")
      .select("role")
      .eq("organization_id", organizationId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (!target) {
      return NextResponse.json({ error: "Member not found." }, { status: 404 });
    }

    if (target.role === "owner") {
      return NextResponse.json(
        { error: "Cannot remove the organization owner." },
        { status: 400 }
      );
    }

    await admin
      .from("organization_members")
      .delete()
      .eq("organization_id", organizationId)
      .eq("user_id", memberId);

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "staff.member_removed",
      resourceType: "organization_member",
      resourceId: memberId,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to remove staff" },
      { status: 500 }
    );
  }
}
