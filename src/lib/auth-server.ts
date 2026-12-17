import {
  createClient as createSupabaseClient,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";
import { isServiceRoleConfigured } from "./config";
import { createClient as createServerSupabase } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";
import type { Profile } from "./types";

function getBearerClient(request?: Request): SupabaseClient | null {
  const authHeader = request?.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!token || !url || !anonKey) {
    return null;
  }
  return createSupabaseClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

/**
 * Resolves the authenticated user from either:
 * 1. `Authorization: Bearer <supabase_access_token>` (used by qubilling / app.ourdomain.com), OR
 * 2. Next.js SSR session cookies (used by Qubill website).
 */
export async function getRequestUser(request?: Request): Promise<User | null> {
  const authHeader = request?.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    const bearerClient = getBearerClient(request);
    if (token && bearerClient) {
      const { data } = await bearerClient.auth.getUser(token);
      if (data.user) {
        return data.user;
      }
    }
  }

  try {
    const supabase = await createServerSupabase();
    const { data } = await supabase.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

/**
 * Returns a Supabase client suitable for verified platform-admin reads/RPCs.
 * Prefers service-role when configured, and falls back to the authenticated
 * session client (which is authorized by `private.is_platform_admin()` RLS).
 */
export async function getAdminDataClient(
  request?: Request
): Promise<SupabaseClient> {
  if (isServiceRoleConfigured()) {
    return createAdminClient();
  }
  const bearerClient = getBearerClient(request);
  if (bearerClient) {
    return bearerClient;
  }
  return createServerSupabase();
}

export async function requirePlatformAdmin(
  request?: Request
): Promise<{ user: User; profile: Profile } | null> {
  const user = await getRequestUser(request);
  if (!user) return null;

  try {
    const client = await getAdminDataClient(request);
    const { data } = await client
      .from("profiles")
      .select(
        "id, full_name, email, phone, is_platform_admin, created_at, updated_at"
      )
      .eq("id", user.id)
      .single();

    if (!data || !data.is_platform_admin) {
      return null;
    }

    return { user, profile: data as Profile };
  } catch {
    return null;
  }
}

export async function verifyOrgMembership(
  userId: string,
  organizationId: string,
  requireOwnerOrAdmin: boolean = false
): Promise<{ isMember: boolean; role: string | null; serviceRoleError?: boolean }> {
  const admin = createAdminClient();
  const [{ data: memberRows }, { data: org }, { data: profile }] =
    await Promise.all([
      admin
        .from("organization_members")
        .select("role, status")
        .eq("organization_id", organizationId)
        .eq("user_id", userId)
        .eq("status", "active"),
      admin
        .from("organizations")
        .select("id, owner_id")
        .eq("id", organizationId)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("is_platform_admin")
        .eq("id", userId)
        .maybeSingle(),
    ]);

  // If service-role client couldn't read the organization at all, check via user's SSR client
  if (!org) {
    try {
      const ssr = await createServerSupabase();
      const { data: ssrOrg } = await ssr
        .from("organizations")
        .select("id, owner_id")
        .eq("id", organizationId)
        .maybeSingle();
      if (ssrOrg) {
        return { isMember: false, role: null, serviceRoleError: true };
      }
    } catch {
      // Ignore SSR fallback error
    }
    return { isMember: false, role: null };
  }

  const isOrgOwner = org.owner_id === userId;
  const activeRoles = (memberRows ?? []).map((r) => r.role);

  if (isOrgOwner || activeRoles.includes("owner")) {
    return { isMember: true, role: "owner" };
  }

  if (activeRoles.includes("admin") || profile?.is_platform_admin) {
    return { isMember: true, role: "admin" };
  }

  if (activeRoles.length === 0) {
    return { isMember: false, role: null };
  }

  if (requireOwnerOrAdmin) {
    return { isMember: false, role: activeRoles[0] ?? null };
  }

  return { isMember: true, role: activeRoles[0] ?? null };
}

/**
 * Guarantees a platform admin account has an active, long-lived complimentary
 * Demo Engine workspace (organization + primary outlet + subscription + license)
 * so the exact same admin credentials work seamlessly on Qubilling for live demos.
 */
export async function ensureAdminDemoEngineWorkspace(
  user: User,
  request?: Request
): Promise<{ organizationId: string | null; expiresAt: string }> {
  const now = new Date();
  const demoEnd = new Date(now);
  demoEnd.setUTCFullYear(demoEnd.getUTCFullYear() + 10);
  const demoEndIso = demoEnd.toISOString();

  if (!isServiceRoleConfigured()) {
    const client = await getAdminDataClient(request);
    const { data: orgId, error } = await client.rpc("ensure_admin_demo_engine");
    if (error) {
      throw new Error(error.message);
    }
    return {
      organizationId: typeof orgId === "string" ? orgId : null,
      expiresAt: demoEndIso,
    };
  }

  const admin = createAdminClient();
  const { data: membership } = await admin
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  let orgId = membership?.organization_id ?? null;

  if (!orgId) {
    const { data: newOrg, error: orgErr } = await admin
      .from("organizations")
      .insert({
        owner_id: user.id,
        name: "Qubill Demo Engine",
        billing_email: user.email ?? "",
        status: "active",
        max_outlets: 25,
        max_devices: 50,
        settings: {
          currency: "INR",
          gst_enabled: true,
          offline_grace_days: 30,
          is_demo_engine: true,
        },
      })
      .select("id")
      .single();

    if (orgErr || !newOrg) {
      throw new Error(orgErr?.message || "Failed to create Demo Engine workspace");
    }
    orgId = newOrg.id;

    await admin.from("organization_members").upsert(
      {
        organization_id: orgId,
        user_id: user.id,
        role: "owner",
        status: "active",
      },
      { onConflict: "organization_id,user_id" }
    );

    await admin.from("outlets").insert({
      organization_id: orgId,
      name: "Demo Flagship Outlet",
      code: "DEMO-001",
      city: "Bengaluru",
      is_primary: true,
      status: "active",
    });
  } else {
    const { data: existingOrg } = await admin
      .from("organizations")
      .select("settings")
      .eq("id", orgId)
      .maybeSingle();

    await admin
      .from("organizations")
      .update({
        status: "active",
        max_outlets: 25,
        max_devices: 50,
        settings: {
          ...(existingOrg?.settings && typeof existingOrg.settings === "object"
            ? existingOrg.settings
            : {}),
          is_demo_engine: true,
        },
      })
      .eq("id", orgId);

    const { count: outletCount } = await admin
      .from("outlets")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", orgId);

    if (!outletCount || outletCount === 0) {
      await admin.from("outlets").insert({
        organization_id: orgId,
        name: "Demo Flagship Outlet",
        code: "DEMO-001",
        city: "Bengaluru",
        is_primary: true,
        status: "active",
      });
    }
  }

  const { data: businessPlan } = await admin
    .from("plans")
    .select("id")
    .eq("slug", "business")
    .maybeSingle();

  const { data: sub } = await admin
    .from("subscriptions")
    .upsert(
      {
        organization_id: orgId,
        plan_id: businessPlan?.id ?? null,
        plan_slug: "business",
        billing_cycle: "annual",
        status: "complimentary",
        trial_started_at: now.toISOString(),
        trial_ends_at: demoEndIso,
        current_period_start: now.toISOString(),
        current_period_end: demoEndIso,
        cancel_at_period_end: false,
        cancelled_at: null,
        complimentary_reason: "Platform Admin Demo Engine",
      },
      { onConflict: "organization_id" }
    )
    .select("id")
    .single();

  await admin
    .from("trials")
    .update({ status: "converted" })
    .eq("organization_id", orgId);

  await admin.from("licenses").upsert(
    {
      organization_id: orgId,
      subscription_id: sub?.id ?? null,
      entitlement_type: "complimentary",
      status: "active",
      max_outlets: 25,
      max_devices: 50,
      offline_validity_hours: 720,
      grace_period_days: 30,
      issued_at: now.toISOString(),
      expires_at: demoEndIso,
      metadata: { is_demo_engine: true },
    },
    { onConflict: "organization_id" }
  );

  return { organizationId: orgId, expiresAt: demoEndIso };
}
