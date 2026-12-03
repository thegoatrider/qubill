import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import {
  getRequestUser,
  requirePlatformAdmin,
  verifyOrgMembership,
} from "@/lib/auth-server";
import { getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  try {
    const admin = createAdminClient();
    const { data: device } = await admin
      .from("devices")
      .select("id, organization_id, device_name")
      .eq("id", id)
      .maybeSingle();

    if (!device) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }

    const [membership, platformAdmin] = await Promise.all([
      verifyOrgMembership(user.id, device.organization_id, true),
      requirePlatformAdmin(request),
    ]);

    if (!membership.isMember && !platformAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const nowIso = new Date().toISOString();

    await Promise.all([
      admin
        .from("devices")
        .update({
          status: "revoked",
          revoked_at: nowIso,
          revoked_by: user.id,
        })
        .eq("id", id),
      admin
        .from("license_activations")
        .update({
          status: "revoked",
          revoked_at: nowIso,
        })
        .eq("device_id", id),
    ]);

    await recordAuditLog({
      actorUserId: user.id,
      organizationId: device.organization_id,
      action: "device.revoked",
      resourceType: "device",
      resourceId: id,
      metadata: {
        device_name: device.device_name,
        by_platform_admin: Boolean(platformAdmin),
      },
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ ok: true, revokedAt: nowIso });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Revocation failed" },
      { status: 500 }
    );
  }
}
