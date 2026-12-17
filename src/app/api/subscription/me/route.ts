import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { PRICING_PLANS } from "@/config/pricing";
import { getRequestUser } from "@/lib/auth-server";
import { getAppConfig, isServiceRoleConfigured } from "@/lib/config";
import { buildSubscriptionCorsHeaders } from "@/lib/cors";
import { computeLiveSubscriptionStatus } from "@/lib/licensing";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildSubscriptionCorsHeaders(request),
  });
}

function resolvePlanName(planSlug: string | null | undefined): string | null {
  if (!planSlug) return null;
  const matched = PRICING_PLANS.find((p) => p.slug === planSlug);
  if (matched) return matched.name;
  return planSlug.charAt(0).toUpperCase() + planSlug.slice(1);
}

export async function GET(request: Request) {
  const corsHeaders = buildSubscriptionCorsHeaders(request);
  const headers = {
    ...corsHeaders,
    "Cache-Control": "no-store, max-age=0",
  };

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401, headers }
    );
  }

  try {
    let client;
    if (isServiceRoleConfigured()) {
      client = createAdminClient();
    } else {
      const authHeader = request.headers.get("authorization");
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
      if (authHeader?.toLowerCase().startsWith("bearer ") && url && anonKey) {
        const token = authHeader.slice(7).trim();
        client = createSupabaseClient(url, anonKey, {
          auth: { persistSession: false, autoRefreshToken: false },
          global: { headers: { Authorization: `Bearer ${token}` } },
        });
      } else {
        client = await createServerSupabase();
      }
    }

    const [{ data: profile }, { data: membership }] = await Promise.all([
      client
        .from("profiles")
        .select("is_platform_admin")
        .eq("id", user.id)
        .maybeSingle(),
      client
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

    const now = new Date();
    const { siteUrl } = getAppConfig();
    const paymentUrl = `${siteUrl}/dashboard/subscription`;

    if (profile?.is_platform_admin) {
      return NextResponse.json(
        {
          status: "active",
          plan_name: "Demo Engine",
          plan_slug: "business",
          billing_cycle: "annual",
          expires_at: null,
          days_remaining: 365,
          requires_payment: false,
          payment_url: paymentUrl,
          message: null,
          server_time: now.toISOString(),
        },
        { status: 200, headers }
      );
    }

    if (!membership?.organization_id) {
      return NextResponse.json(
        {
          status: "none",
          plan_name: null,
          plan_slug: null,
          billing_cycle: null,
          expires_at: null,
          days_remaining: 0,
          requires_payment: true,
          payment_url: paymentUrl,
          message: "No active subscription. Please choose a plan and complete payment.",
          server_time: now.toISOString(),
        },
        { status: 200, headers }
      );
    }

    const { data: sub, error } = await client
      .from("subscriptions")
      .select("plan_slug, billing_cycle, status, current_period_end")
      .eq("organization_id", membership.organization_id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Unable to load subscription status." },
        { status: 500, headers }
      );
    }

    const status = computeLiveSubscriptionStatus(sub, now);
    const expiresAt = sub?.current_period_end ?? null;
    const daysRemaining =
      status === "active" && expiresAt
        ? Math.max(
            0,
            Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 86_400_000)
          )
        : 0;

    return NextResponse.json(
      {
        status,
        plan_name: resolvePlanName(sub?.plan_slug),
        plan_slug: sub?.plan_slug ?? null,
        billing_cycle: sub?.billing_cycle ?? null,
        expires_at: expiresAt,
        days_remaining: daysRemaining,
        requires_payment: status !== "active",
        payment_url: paymentUrl,
        message:
          status === "active"
            ? null
            : status === "expired"
              ? "Your subscription has expired. Please recharge to continue using Qubill."
              : "No active subscription. Please choose a plan and complete payment.",
        server_time: now.toISOString(),
      },
      { status: 200, headers }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to load subscription status." },
      { status: 500, headers }
    );
  }
}
