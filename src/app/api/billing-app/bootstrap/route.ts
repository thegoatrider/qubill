import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getAppConfig } from "@/lib/config";
import { buildBillingCorsHeaders } from "@/lib/cors";
import { evaluateEntitlement } from "@/lib/licensing";
import {
  computeSubscriptionState,
  type ManualSubscriptionRecord,
} from "@/lib/manual-subscriptions";
import { calculateTrialCountdown } from "@/lib/pricing";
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
    const [{ data: profile }, { data: initialMemberships }, manualSubRes] =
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
        supabase
          .from("manual_subscriptions")
          .select("*")
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

    const manualSub = manualSubRes.error
      ? null
      : ((manualSubRes.data as ManualSubscriptionRecord | null) ?? null);
    const manualState = computeSubscriptionState(manualSub);
    const isPlatformAdmin = Boolean(profile?.is_platform_admin);
    const hasManualAccess =
      isPlatformAdmin ||
      manualState.status === "active" ||
      manualState.status === "trial";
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

      const access = {
        allowed: hasManualAccess && (org.status ?? "active") === "active",
      };

      const { siteUrl } = getAppConfig();

      return {
        ...org,
        role: roleByOrg.get(org.id) ?? "owner",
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
              effective_status: access.allowed
                ? "active"
                : (entitlement?.effectiveStatus ?? "expired"),
              can_bill: access.allowed,
              requires_payment: !access.allowed,
              payment_url: `${siteUrl}/dashboard/subscription`,
              allow_data_export: true,
            }
          : {
              effective_status: access.allowed ? "active" : "expired",
              can_bill: access.allowed,
              requires_payment: !access.allowed,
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
        manual_subscription: {
          status: manualState.status,
          plan_name: manualSub?.plan_name ?? null,
          expires_at: manualSub?.expires_at ?? null,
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
