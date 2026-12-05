import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { buildBillingCorsHeaders } from "@/lib/cors";
import {
  evaluateEntitlement,
  getConfiguredSigningKeys,
  hasActiveSoftwareAccess,
  signLicensePayload,
  type LicenseTokenPayload,
} from "@/lib/licensing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildBillingCorsHeaders(request, "POST, OPTIONS"),
  });
}

interface ActivateDeviceBody {
  organizationId?: string;
  outletId?: string;
  deviceIdentifier?: string;
  deviceName?: string;
  platform?: string;
  appVersion?: string;
}

export async function POST(request: Request) {
  const headers = buildBillingCorsHeaders(request, "POST, OPTIONS");
  const ip = getClientIp(request);
  const rl = checkRateLimit(`device-activate:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429, headers });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }

  let body: ActivateDeviceBody;
  try {
    body = (await request.json()) as ActivateDeviceBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId = body.organizationId?.trim();
  const outletId = body.outletId?.trim();
  const deviceName = body.deviceName?.trim();
  const deviceIdentifier =
    body.deviceIdentifier?.trim() ||
    `dev_${crypto.randomBytes(8).toString("hex")}`;

  if (!organizationId || !outletId || !deviceName) {
    return NextResponse.json(
      { error: "organizationId, outletId, and deviceName are required." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, false);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createAdminClient();
    const [{ data: org }, { data: outlet }, { data: sub }, { data: license }] =
      await Promise.all([
        admin
          .from("organizations")
          .select("id, status, max_outlets, max_devices")
          .eq("id", organizationId)
          .single(),
        admin
          .from("outlets")
          .select("id, organization_id, status")
          .eq("id", outletId)
          .eq("organization_id", organizationId)
          .single(),
        admin
          .from("subscriptions")
          .select("id, status, trial_claimed, trial_ends_at, current_period_end")
          .eq("organization_id", organizationId)
          .maybeSingle(),
        admin
          .from("licenses")
          .select("*")
          .eq("organization_id", organizationId)
          .maybeSingle(),
      ]);

    if (!org || org.status !== "active") {
      return NextResponse.json(
        { error: "Organization is inactive or suspended." },
        { status: 403 }
      );
    }

    if (!outlet || outlet.status !== "active") {
      return NextResponse.json(
        { error: "Selected outlet is not active in this organization." },
        { status: 404 }
      );
    }

    if (!license) {
      return NextResponse.json(
        { error: "No license entitlement found for this organization." },
        { status: 404 }
      );
    }

    const evaluation = evaluateEntitlement({
      status: license.status,
      expiresAt: license.expires_at,
      gracePeriodDays: license.grace_period_days,
    });

    const access = hasActiveSoftwareAccess({
      orgStatus: org.status,
      subscriptionStatus: sub?.status ?? null,
      trialClaimed: sub?.trial_claimed ?? true,
      trialEndsAt: sub?.trial_ends_at ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      licenseStatus: license.status,
      licenseExpiresAt: license.expires_at,
    });

    if (!evaluation.canBill || !access.allowed) {
      return NextResponse.json(
        {
          error:
            access.reason === "trial_not_claimed"
              ? "Please claim your 45-day free trial or choose a plan before activating counter devices."
              : "Your 45-day free trial or subscription has ended. Please subscribe to activate billing devices.",
          entitlement: evaluation,
          requiresPayment: access.reason === "payment_required",
        },
        { status: 402, headers }
      );
    }

    // Check existing device vs device limit
    const [{ data: existingDevice }, { count: activeCount }] = await Promise.all([
      admin
        .from("devices")
        .select("id, status")
        .eq("organization_id", organizationId)
        .eq("device_identifier", deviceIdentifier)
        .maybeSingle(),
      admin
        .from("devices")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .eq("status", "active"),
    ]);

    const maxDevices = license.max_devices ?? org.max_devices ?? 2;
    const isAlreadyActive = existingDevice?.status === "active";

    if (!isAlreadyActive && (activeCount ?? 0) >= maxDevices) {
      return NextResponse.json(
        {
          error: `Active device limit reached (${activeCount}/${maxDevices}). Revoke an unused device or upgrade your plan.`,
        },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const { data: device, error: deviceErr } = await admin
      .from("devices")
      .upsert(
        {
          organization_id: organizationId,
          outlet_id: outletId,
          user_id: user.id,
          device_identifier: deviceIdentifier,
          device_name: deviceName,
          platform: body.platform?.trim() || "pwa",
          app_version: body.appVersion?.trim() || "1.0.0",
          status: "active",
          last_active_at: nowIso,
          revoked_at: null,
          revoked_by: null,
        },
        { onConflict: "organization_id,device_identifier" }
      )
      .select("*")
      .single();

    if (deviceErr || !device) {
      return NextResponse.json(
        { error: deviceErr?.message || "Failed to register device" },
        { status: 500 }
      );
    }

    // Sign license payload with server Ed25519 private key if configured
    const { privateKeyPem, keyId } = getConfiguredSigningKeys();
    const payload: LicenseTokenPayload = {
      lic_id: license.id,
      org_id: organizationId,
      outlet_id: outletId,
      device_id: device.id,
      sub_id: sub?.id ?? null,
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

    await admin.from("license_activations").upsert(
      {
        license_id: license.id,
        organization_id: organizationId,
        outlet_id: outletId,
        device_id: device.id,
        user_id: user.id,
        subscription_id: sub?.id ?? null,
        status: "active",
        activated_at: nowIso,
        expires_at: license.expires_at,
        last_verified_at: nowIso,
        revoked_at: null,
        signed_token: signedToken,
      },
      { onConflict: "license_id,device_id" }
    );

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "device.activated",
      resourceType: "device",
      resourceId: device.id,
      metadata: {
        device_name: deviceName,
        outlet_id: outletId,
        signed: Boolean(signedToken),
      },
      ipAddress: ip,
    });

    try {
      await admin.from("software_downloads").insert({
        user_id: user.id,
        organization_id: organizationId,
        email: user.email ?? "",
        event_type: "device_activated",
        platform: body.platform?.trim() || "pwa",
        app_version: body.appVersion?.trim() || "1.0.0",
        source_page: "billing_app",
        user_agent: (request.headers.get("user-agent") ?? "").slice(0, 500),
        ip_address: ip,
        metadata: {
          device_id: device.id,
          device_name: deviceName,
          outlet_id: outletId,
        },
      });
    } catch {
      // Non-blocking telemetry if migration is pending
    }

    return NextResponse.json(
      {
        device,
        entitlement: evaluation,
        signedToken,
        signingConfigured: Boolean(signedToken),
      },
      { status: 201, headers }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Device activation failed",
      },
      { status: 500, headers }
    );
  }
}
