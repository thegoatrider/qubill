import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth-server";
import { getAppConfig } from "@/lib/config";
import { evaluateEntitlement } from "@/lib/licensing";
import { calculateTrialCountdown } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("origin");
  const { billingAppUrl, siteUrl } = getAppConfig();
  const allowed = [billingAppUrl, siteUrl];
  const allowOrigin =
    origin && allowed.includes(origin) ? origin : billingAppUrl;

  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    Vary: "Origin",
  };
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: corsHeaders(request) });
}

/**
 * Shared-authentication bootstrap endpoint for the existing restaurant billing
 * web application (app.ourdomain.com). Accepts a Supabase Auth Bearer token or
 * cookie session and returns authorized organizations, outlets, subscription,
 * and license entitlement.
 */
export async function GET(request: Request) {
  const headers = corsHeaders(request);
  const ip = getClientIp(request);
  const rl = checkRateLimit(`bootstrap:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers }
    );
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers }
    );
  }

  try {
    const admin = createAdminClient();

    const [{ data: profile }, { data: memberships }] = await Promise.all([
      admin
        .from("profiles")
        .select("id, full_name, email, phone")
        .eq("id", user.id)
        .maybeSingle(),
      admin
        .from("organization_members")
        .select("organization_id, role, status")
        .eq("user_id", user.id)
        .eq("status", "active"),
    ]);

    const orgIds = (memberships ?? []).map((m) => m.organization_id);
    if (orgIds.length === 0) {
      return NextResponse.json(
        {
          user: {
            id: user.id,
            email: user.email ?? profile?.email ?? "",
            full_name: profile?.full_name ?? "",
            phone: profile?.phone ?? "",
          },
          organizations: [],
        },
        { headers }
      );
    }

    const [{ data: orgs }, { data: outlets }, { data: subs }, { data: licenses }] =
      await Promise.all([
        admin
          .from("organizations")
          .select("id, name, status, gstin, max_outlets, max_devices")
          .in("id", orgIds),
        admin
          .from("outlets")
          .select("id, organization_id, name, code, city, status, is_primary")
          .in("organization_id", orgIds)
          .order("is_primary", { ascending: false }),
        admin
          .from("subscriptions")
          .select(
            "id, organization_id, plan_slug, billing_cycle, status, trial_started_at, trial_ends_at, current_period_end, cancel_at_period_end"
          )
          .in("organization_id", orgIds),
        admin
          .from("licenses")
          .select(
            "id, organization_id, entitlement_type, status, max_outlets, max_devices, offline_validity_hours, grace_period_days, expires_at, key_id"
          )
          .in("organization_id", orgIds),
      ]);

    const roleByOrg = new Map(
      (memberships ?? []).map((m) => [m.organization_id, m.role])
    );

    const payload = (orgs ?? []).map((org) => {
      const sub = (subs ?? []).find((s) => s.organization_id === org.id) ?? null;
      const lic =
        (licenses ?? []).find((l) => l.organization_id === org.id) ?? null;

      const trialInfo = sub
        ? calculateTrialCountdown(
            sub.trial_started_at,
            sub.trial_ends_at,
            sub.status === "active" || sub.status === "complimentary"
              ? "converted"
              : sub.status === "expired" || sub.status === "cancelled"
                ? "expired"
                : "active"
          )
        : null;

      const entitlement = lic
        ? evaluateEntitlement({
            status: lic.status,
            expiresAt: lic.expires_at,
            gracePeriodDays: lic.grace_period_days,
          })
        : null;

      return {
        ...org,
        role: roleByOrg.get(org.id) ?? "staff",
        outlets: (outlets ?? []).filter((o) => o.organization_id === org.id),
        subscription: sub
          ? {
              ...sub,
              days_remaining: trialInfo?.daysLeft ?? 0,
            }
          : null,
        license: lic
          ? {
              ...lic,
              effective_status: entitlement?.effectiveStatus ?? lic.status,
              can_bill:
                org.status === "active" && Boolean(entitlement?.canBill),
              allow_data_export: true,
            }
          : null,
      };
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email ?? profile?.email ?? "",
          full_name: profile?.full_name ?? "",
          phone: profile?.phone ?? "",
        },
        organizations: payload,
      },
      { headers }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unable to load billing bootstrap context",
      },
      { status: 500, headers }
    );
  }
}
