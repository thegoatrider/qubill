import { createClient as createSupabaseClient, type User } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";
import type { Profile } from "./types";

/**
 * Resolves the authenticated user from either:
 * 1. `Authorization: Bearer <supabase_access_token>` (used by app.ourdomain.com), OR
 * 2. Next.js SSR session cookies (used by www.ourdomain.com).
 */
export async function getRequestUser(request?: Request): Promise<User | null> {
  const authHeader = request?.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    if (token && url && anonKey) {
      const client = createSupabaseClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      });
      const { data } = await client.auth.getUser(token);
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

export async function requirePlatformAdmin(
  request?: Request
): Promise<{ user: User; profile: Profile } | null> {
  const user = await getRequestUser(request);
  if (!user) return null;

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("profiles")
      .select("id, full_name, email, phone, is_platform_admin, created_at, updated_at")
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
): Promise<{ isMember: boolean; role: string | null }> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("organization_members")
    .select("role, status")
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (!data) {
    return { isMember: false, role: null };
  }

  if (requireOwnerOrAdmin && data.role !== "owner" && data.role !== "admin") {
    return { isMember: false, role: data.role };
  }

  return { isMember: true, role: data.role };
}
