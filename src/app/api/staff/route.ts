import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { getAppConfig, isServiceRoleConfigured } from "@/lib/config";
import { renderEmailLayout, sendTransactionalEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrgRole } from "@/lib/types";

const ALLOWED_STAFF_ROLES: Exclude<OrgRole, "owner">[] = [
  "admin",
  "manager",
  "cashier",
  "kitchen",
  "staff",
];

interface AddStaffBody {
  organizationId?: string;
  email?: string;
  fullName?: string;
  role?: Exclude<OrgRole, "owner">;
  password?: string;
}

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: AddStaffBody;
  try {
    body = (await request.json()) as AddStaffBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId = body.organizationId?.trim();
  const email = body.email?.trim().toLowerCase();
  const fullName = body.fullName?.trim() || "";
  const role = body.role ?? "cashier";
  const password = body.password?.trim() || "";

  if (!organizationId || !email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Valid organizationId and staff email are required." },
      { status: 400 }
    );
  }

  if (!ALLOWED_STAFF_ROLES.includes(role)) {
    return NextResponse.json(
      { error: "Role must be admin, manager, cashier, kitchen, or staff." },
      { status: 400 }
    );
  }

  if (password && password.length < 8) {
    return NextResponse.json(
      { error: "Temporary password must be at least 8 characters." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json(
        { error: "Only owners or admins can manage staff." },
        { status: 403 }
      );
    }

    if (!isServiceRoleConfigured()) {
      return NextResponse.json(
        { error: "Staff management requires server configuration." },
        { status: 503 }
      );
    }

    const admin = createAdminClient();
    const { data: org } = await admin
      .from("organizations")
      .select("id, name")
      .eq("id", organizationId)
      .single();

    if (!org) {
      return NextResponse.json(
        { error: "Organization not found." },
        { status: 404 }
      );
    }

    // Check if an account with this email already exists in profiles
    const { data: existingProfile } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .ilike("email", email)
      .maybeSingle();

    let targetUserId = existingProfile?.id ?? null;

    // If owner supplied a temporary password and user doesn't exist, create confirmed account immediately
    if (!targetUserId && password) {
      const { data: created, error: createErr } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: fullName,
          },
        });

      if (createErr) {
        return NextResponse.json({ error: createErr.message }, { status: 400 });
      }
      targetUserId = created.user?.id ?? null;
    }

    if (targetUserId) {
      // Attach directly to organization_members with chosen role
      const { error: memberErr } = await admin
        .from("organization_members")
        .upsert(
          {
            organization_id: organizationId,
            user_id: targetUserId,
            role,
            status: "active",
          },
          { onConflict: "organization_id,user_id" }
        );

      if (memberErr) {
        return NextResponse.json(
          { error: memberErr.message },
          { status: 500 }
        );
      }

      if (fullName) {
        await admin
          .from("profiles")
          .upsert(
            { id: targetUserId, email, full_name: fullName },
            { onConflict: "id" }
          );
      }

      await recordAuditLog({
        actorUserId: user.id,
        organizationId,
        action: "staff.member_added",
        resourceType: "organization_member",
        resourceId: targetUserId,
        metadata: { email, role },
      });

      return NextResponse.json(
        { ok: true, mode: "attached", userId: targetUserId },
        { status: 201 }
      );
    }

    // Otherwise create a pending invitation so when they sign up, they auto-join with this role
    const { data: invite, error: inviteErr } = await admin
      .from("staff_invitations")
      .upsert(
        {
          organization_id: organizationId,
          email,
          full_name: fullName,
          role,
          status: "pending",
          invited_by: user.id,
        },
        { onConflict: "organization_id,email" }
      )
      .select("id")
      .single();

    if (inviteErr) {
      return NextResponse.json({ error: inviteErr.message }, { status: 500 });
    }

    const { appName, siteUrl } = getAppConfig();
    await sendTransactionalEmail({
      organizationId,
      to: email,
      templateKey: "welcome",
      dedupeKey: `staff_invite:${organizationId}:${email}:${Date.now()}`,
      subject: `You're invited to ${org.name} on ${appName}`,
      html: renderEmailLayout({
        heading: `Join ${org.name} as ${role}`,
        bodyHtml: `<p>You have been invited to join <strong>${org.name}</strong> on ${appName} with the <strong>${role}</strong> role.</p><p>Create your account using this email address (${email}) to automatically access the workspace and Qubilling POS.</p>`,
        ctaLabel: "Accept Invite & Create Account",
        ctaUrl: `${siteUrl}/signup`,
      }),
    });

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "staff.invited",
      resourceType: "staff_invitation",
      resourceId: invite.id,
      metadata: { email, role },
    });

    return NextResponse.json(
      { ok: true, mode: "invited", invitationId: invite.id },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add staff member" },
      { status: 500 }
    );
  }
}
