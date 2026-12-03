import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { createAdminClient } from "@/lib/supabase/admin";

interface UpdateOutletBody {
  name?: string;
  city?: string;
  address?: string;
  phone?: string;
  gstin?: string;
  status?: "active" | "inactive";
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: UpdateOutletBody;
  try {
    body = (await request.json()) as UpdateOutletBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("outlets")
      .select("id, organization_id, is_primary")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Outlet not found" }, { status: 404 });
    }

    const membership = await verifyOrgMembership(
      user.id,
      existing.organization_id,
      true
    );
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const patch: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) {
      patch.name = body.name.trim();
    }
    if (typeof body.city === "string") patch.city = body.city.trim();
    if (typeof body.address === "string") patch.address = body.address.trim();
    if (typeof body.phone === "string") patch.phone = body.phone.trim();
    if (typeof body.gstin === "string") patch.gstin = body.gstin.trim();
    if (
      body.status &&
      (body.status === "active" || body.status === "inactive")
    ) {
      if (existing.is_primary && body.status === "inactive") {
        return NextResponse.json(
          { error: "Primary outlet cannot be deactivated." },
          { status: 400 }
        );
      }
      patch.status = body.status;
    }

    const { data: updated, error } = await admin
      .from("outlets")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await recordAuditLog({
      actorUserId: user.id,
      organizationId: existing.organization_id,
      action: "outlet.updated",
      resourceType: "outlet",
      resourceId: id,
      metadata: patch,
    });

    return NextResponse.json({ outlet: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Update failed" },
      { status: 500 }
    );
  }
}
