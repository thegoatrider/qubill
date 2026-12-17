import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getAppConfig } from "@/lib/config";
import { buildBillingCorsHeaders } from "@/lib/cors";
import {
  computeLiveSubscriptionStatus,
  evaluateEntitlement,
  hasActiveSoftwareAccess,
} from "@/lib/licensing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildBillingCorsHeaders(request, "GET, OPTIONS"),
  });
}

/**
 * Shared-authentication bootstrap endpoint for `qubilling` (https://qubilling.vercel.app).
 * Accepts `Authorization: Bearer <supabase_access_token>` (or SSR session cookies)
 * and queries strictly through the caller's own RLS-enforced Supabase client.
 */
export async function GET(request: Request) {
  const headers = buildBillingCorsHeaders(request, "GET, OPTIONS");
  const ip = getClientIp(request);
  const rl = checkRateLimit(`bootstrap:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    return NextResponse.json(
      { error: "Supabase environment variables are not configured." },
      { status: 503, headers }
    );
  }

  try {
    const authHeader = request.headers.get("authorization");
    let supabase;
    let user = null;

    if (authHeader?.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      supabase = createSupabaseClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data } = await supabase.auth.getUser(token);
      user = data.user ?? null;
    } else {
      supabase = await createServerSupabase();
      const { data } = await supabase.auth.getUser();
      user = data.user ?? null;
    }

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers }
      );
    }

    // All queries below run strictly under Postgres RLS for `auth.uid() = user.id`.
    // Scope explicitly to this user's own active memberships so platform admins
    // signing into Qubilling as the Demo Engine only receive their own demo workspace.
    const [{ data: profile }, { data: initialMemberships }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, phone, is_platform_admin")
          .eq("id", user.id)
          .maybeSingle(),
        supabase
          .from("organization_members")
          .select("organization_id, role, status")
          .eq("user_id", user.id)
          .eq("status", "active"),
      ]);

    const isPlatformAdmin = Boolean(profile?.is_platform_admin);
    let memberships = initialMemberships ?? [];

    if (isPlatformAdmin && memberships.length === 0) {
      await supabase.rpc("ensure_admin_demo_engine");
      const { data: refreshedMemberships } = await supabase
        .from("organization_members")
        .select("organization_id, role, status")
        .eq("user_id", user.id)
        .eq("status", "active");
      memberships = refreshedMemberships ?? [];
    }

    const memberOrgIds = memberships.map((m) => m.organization_id);

    const [
      { data: orgs },
      { data: outlets },
      { data: subs },
      { data: licenses },
    ] =
      memberOrgIds.length > 0
        ? await Promise.all([
            supabase
              .from("organizations")
              .select(
                "id, owner_id, name, billing_email, phone, gstin, state_code, status, max_outlets, max_devices"
              )
              .in("id", memberOrgIds)
              .order("created_at", { ascending: true }),
            supabase
              .from("outlets")
              .select(
                "id, organization_id, name, code, city, address, phone, gstin, state_code, status, is_primary"
              )
              .in("organization_id", memberOrgIds)
              .order("is_primary", { ascending: false })
              .order("created_at", { ascending: true }),
            supabase
              .from("subscriptions")
              .select(
                "id, organization_id, plan_slug, billing_cycle, status, trial_claimed, trial_started_at, trial_ends_at, current_period_start, current_period_end, cancel_at_period_end"
              )
              .in("organization_id", memberOrgIds),
            supabase
              .from("licenses")
              .select(
                "id, organization_id, entitlement_type, status, max_outlets, max_devices, offline_validity_hours, grace_period_days, expires_at, key_id"
              )
              .in("organization_id", memberOrgIds),
          ])
        : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];

    const roleByOrg = new Map(
      memberships.map((m) => [m.organization_id, m.role])
    );

    const now = new Date();
    const payload = (orgs ?? []).map((org) => {
      const sub = (subs ?? []).find((s) => s.organization_id === org.id) ?? null;
      const lic =
        (licenses ?? []).find((l) => l.organization_id === org.id) ?? null;

      const liveStatus = isPlatformAdmin
        ? "active"
        : computeLiveSubscriptionStatus(sub, now);

      const entitlement = lic
        ? evaluateEntitlement({
            status: lic.status,
            expiresAt: lic.expires_at,
            gracePeriodDays: lic.grace_period_days,
          })
        : null;

      const access = hasActiveSoftwareAccess(
        {
          isPlatformAdmin,
          orgStatus: org.status ?? "active",
          subscriptionStatus: sub?.status ?? null,
          currentPeriodEnd: sub?.current_period_end ?? null,
          licenseStatus: lic?.status ?? null,
          licenseExpiresAt: lic?.expires_at ?? null,
        },
        now
      );

      const daysRemaining =
        sub?.current_period_end && liveStatus === "active"
          ? Math.max(
              0,
              Math.ceil(
                (new Date(sub.current_period_end).getTime() - now.getTime()) /
                  86_400_000
              )
            )
          : 0;

      const { siteUrl } = getAppConfig();
      const expiredMessage = access.allowed
        ? null
        : access.reason === "suspended"
          ? "Your organization is suspended. Please contact support."
          : "Your subscription has expired. Please recharge to continue using Qubill.";

      return {
        ...org,
        role: roleByOrg.get(org.id) ?? "owner",
        outlets: (outlets ?? []).filter((o) => o.organization_id === org.id),
        subscription: sub
          ? {
              ...sub,
              live_status: liveStatus,
              days_remaining: daysRemaining,
            }
          : null,
        license: lic
          ? {
              ...lic,
              effective_status: access.allowed
                ? "active"
                : (entitlement?.effectiveStatus === "revoked"
                    ? "revoked"
                    : "expired"),
              can_bill: access.allowed,
              requires_payment: !access.allowed,
              message: expiredMessage,
              payment_url: `${siteUrl}/dashboard/subscription`,
              allow_data_export: true,
            }
          : {
              effective_status: access.allowed ? "active" : "expired",
              can_bill: access.allowed,
              requires_payment: !access.allowed,
              message: expiredMessage,
              payment_url: `${siteUrl}/dashboard/subscription`,
              allow_data_export: true,
            },
      };
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email ?? profile?.email ?? "",
          full_name: profile?.full_name ?? "",
          phone: profile?.phone ?? "",
          is_platform_admin: isPlatformAdmin,
          is_demo_engine: isPlatformAdmin,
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
