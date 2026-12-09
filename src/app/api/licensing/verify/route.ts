import { NextResponse } from "next/server";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { buildBillingCorsHeaders } from "@/lib/cors";
import {
  evaluateEntitlement,
  getConfiguredSigningKeys,
  signLicensePayload,
  type LicenseTokenPayload,
} from "@/lib/licensing";
import {
  computeManualSubscriptionStatus,
  type ManualSubscriptionRecord,
} from "@/lib/manual-subscriptions";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildBillingCorsHeaders(request, "POST, OPTIONS"),
  });
}

interface VerifyLicenseBody {
  organizationId?: string;
  deviceId?: string;
}

/**
 * Online heartbeat & license refresh endpoint called by the billing app.
 * Verifies device revocation and current subscription status, updates
 * `last_active_at`, and issues a freshly signed Ed25519 token.
 */
export async function POST(request: Request) {
  const headers = buildBillingCorsHeaders(request, "POST, OPTIONS");
  const ip = getClientIp(request);
  const rl = checkRateLimit(`license-verify:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  let body: VerifyLicenseBody;
  try {
    body = (await request.json()) as VerifyLicenseBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId = body.organizationId?.trim();
  const deviceId = body.deviceId?.trim();

  if (!organizationId || !deviceId) {
    return NextResponse.json(
      { error: "organizationId and deviceId are required." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, false);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createAdminClient();
    const [
      { data: org },
      { data: device },
      { data: license },
      { data: profile },
      manualSubRes,
    ] = await Promise.all([
        admin
          .from("organizations")
          .select("id, status")
          .eq("id", organizationId)
          .single(),
        admin
          .from("devices")
          .select("id, outlet_id, status")
          .eq("id", deviceId)
          .eq("organization_id", organizationId)
          .single(),
        admin
          .from("licenses")
          .select("*")
          .eq("organization_id", organizationId)
          .single(),
        admin
          .from("profiles")
          .select("is_platform_admin")
          .eq("id", user.id)
          .maybeSingle(),
        admin
          .from("manual_subscriptions")
          .select("status, expires_at")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

    const manualStatus = computeManualSubscriptionStatus(
      manualSubRes.error
        ? null
        : ((manualSubRes.data as Pick<
            ManualSubscriptionRecord,
            "status" | "expires_at"
          > | null) ?? null)
    );
    const hasManualAccess =
      Boolean(profile?.is_platform_admin) ||
      manualStatus === "active" ||
      manualStatus === "trial";

    if (!hasManualAccess) {
      return NextResponse.json(
        {
          valid: false,
          reason: "subscription_inactive",
          allow_data_export: true,
        },
        { headers }
      );
    }

    if (!device || !license || !org) {
      return NextResponse.json(
        { error: "Device or license record not found" },
        { status: 404 }
      );
    }

    if (device.status === "revoked" || org.status !== "active") {
      return NextResponse.json({
        valid: false,
        reason:
          device.status === "revoked"
            ? "device_revoked"
            : "organization_suspended",
        allow_data_export: true,
      });
    }

    const evaluation = evaluateEntitlement({
      status: license.status,
      expiresAt: license.expires_at,
      gracePeriodDays: license.grace_period_days,
    });

    const nowIso = new Date().toISOString();
    await Promise.all([
      admin
        .from("devices")
        .update({ last_active_at: nowIso })
        .eq("id", device.id),
      admin
        .from("license_activations")
        .update({ last_verified_at: nowIso })
        .eq("device_id", device.id),
    ]);

    const { privateKeyPem, keyId } = getConfiguredSigningKeys();
    const payload: LicenseTokenPayload = {
      lic_id: license.id,
      org_id: organizationId,
      outlet_id: device.outlet_id,
      device_id: device.id,
      sub_id: license.subscription_id ?? null,
      entitlement: license.entitlement_type,
      status: evaluation.effectiveStatus,
      max_outlets: license.max_outlets,
      max_devices: license.max_devices,
      offline_validity_hours: license.offline_validity_hours,
      grace_period_days: license.grace_period_days,
      allow_data_export: true,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(new Date(license.expires_at).getTime() / 1000),
      kid: keyId,
    };

    const signedToken = privateKeyPem
      ? signLicensePayload(payload, privateKeyPem)
      : null;

    return NextResponse.json({
      valid: evaluation.canBill,
      entitlement: evaluation,
      signedToken,
      allow_data_export: true,
    }, { headers });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "License verification failed" },
      { status: 500, headers }
    );
  }
}
