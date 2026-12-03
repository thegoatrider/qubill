import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

interface CreateOutletBody {
  organizationId?: string;
  name?: string;
  city?: string;
  address?: string;
  phone?: string;
  gstin?: string;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`outlet-create:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: CreateOutletBody;
  try {
    body = (await request.json()) as CreateOutletBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId = body.organizationId?.trim();
  const name = body.name?.trim();

  if (!organizationId || !name) {
    return NextResponse.json(
      { error: "organizationId and outlet name are required." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createAdminClient();
    const [{ data: org }, { count: existingCount }] = await Promise.all([
      admin
        .from("organizations")
        .select("id, max_outlets")
        .eq("id", organizationId)
        .single(),
      admin
        .from("outlets")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId),
    ]);

    const maxOutlets = org?.max_outlets ?? 1;
    const currentCount = existingCount ?? 0;

    if (currentCount >= maxOutlets) {
      return NextResponse.json(
        {
          error: `Outlet limit reached (${currentCount}/${maxOutlets}). Upgrade your plan to add more outlets.`,
        },
        { status: 409 }
      );
    }

    const code = `OUT-${String(currentCount + 1).padStart(3, "0")}-${Math.floor(
      10 + Math.random() * 89
    )}`;

    const { data: outlet, error } = await admin
      .from("outlets")
      .insert({
        organization_id: organizationId,
        name,
        code,
        city: body.city?.trim() || "",
        address: body.address?.trim() || "",
        phone: body.phone?.trim() || "",
        gstin: body.gstin?.trim() || "",
        is_primary: false,
        status: "active",
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "outlet.created",
      resourceType: "outlet",
      resourceId: outlet.id,
      metadata: { name, code },
      ipAddress: ip,
    });

    return NextResponse.json({ outlet }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to create outlet" },
      { status: 500 }
    );
  }
}
