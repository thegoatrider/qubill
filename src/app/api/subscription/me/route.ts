import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth-server";
import { isServiceRoleConfigured } from "@/lib/config";
import { buildSubscriptionCorsHeaders } from "@/lib/cors";
import {
  computeManualSubscriptionStatus,
  type ManualSubscriptionRecord,
} from "@/lib/manual-subscriptions";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildSubscriptionCorsHeaders(request),
  });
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

    const { data, error } = await client
      .from("manual_subscriptions")
      .select("id, user_id, plan_name, status, starts_at, expires_at")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Unable to load subscription status." },
        { status: 500, headers }
      );
    }

    const now = new Date();
    const record = data as Pick<
      ManualSubscriptionRecord,
      "id" | "user_id" | "plan_name" | "status" | "starts_at" | "expires_at"
    > | null;
    const status = computeManualSubscriptionStatus(record, now);

    return NextResponse.json(
      {
        status,
        plan_name: record?.plan_name ?? null,
        expires_at: record?.expires_at ?? null,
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
