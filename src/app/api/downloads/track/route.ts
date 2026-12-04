import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth-server";
import { isServiceRoleConfigured } from "@/lib/config";
import { buildBillingCorsHeaders } from "@/lib/cors";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import type { SoftwareDownloadEventType } from "@/lib/types";

const ALLOWED_EVENTS = new Set<SoftwareDownloadEventType>([
  "pwa_install",
  "app_launch",
  "installer_download",
  "device_activated",
]);

interface TrackDownloadBody {
  eventType?: string;
  platform?: string;
  appVersion?: string;
  sourcePage?: string;
  metadata?: Record<string, unknown>;
}

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: buildBillingCorsHeaders(request, "POST, OPTIONS"),
  });
}

function detectPlatformFromUserAgent(ua: string): string {
  const lower = ua.toLowerCase();
  if (lower.includes("android")) return "android";
  if (lower.includes("iphone") || lower.includes("ipad") || lower.includes("ipod")) {
    return "ios";
  }
  if (lower.includes("mac os") || lower.includes("macintosh")) return "macos";
  if (lower.includes("windows")) return "windows";
  if (lower.includes("linux")) return "linux";
  return "web";
}

/**
 * Records billing software download, PWA installation, and app launch events
 * into `public.software_downloads` so platform admins can track adoption.
 */
export async function POST(request: Request) {
  const headers = buildBillingCorsHeaders(request, "POST, OPTIONS");
  const ip = getClientIp(request);
  const rl = checkRateLimit(`downloads-track:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers }
    );
  }

  let body: TrackDownloadBody;
  try {
    body = (await request.json()) as TrackDownloadBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers }
    );
  }

  const rawEvent = (body.eventType ?? "app_launch").trim() as SoftwareDownloadEventType;
  const eventType: SoftwareDownloadEventType = ALLOWED_EVENTS.has(rawEvent)
    ? rawEvent
    : "app_launch";

  const userAgent = (request.headers.get("user-agent") ?? "").slice(0, 500);
  const platform = (
    body.platform?.trim().toLowerCase() || detectPlatformFromUserAgent(userAgent)
  ).slice(0, 40);
  const appVersion = (body.appVersion?.trim() || "1.0.0").slice(0, 32);
  const sourcePage = (body.sourcePage?.trim() || "/download").slice(0, 120);

  try {
    const user = await getRequestUser(request);

    let organizationId: string | null = null;
    let organizationName = "";
    let fullName = "";
    let email = user?.email ?? "";

    const useServiceRole = isServiceRoleConfigured();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

    if (!url || !anonKey) {
      return NextResponse.json({ ok: true, recorded: false }, { headers });
    }

    const dbClient = useServiceRole
      ? createAdminClient()
      : user
        ? await createServerSupabase()
        : createSupabaseClient(url, anonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          });

    if (user) {
      const [{ data: profile }, { data: membership }] = await Promise.all([
        dbClient
          .from("profiles")
          .select("full_name, email")
          .eq("id", user.id)
          .maybeSingle(),
        dbClient
          .from("organization_members")
          .select("organization_id")
          .eq("user_id", user.id)
          .eq("status", "active")
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle(),
      ]);

      fullName = profile?.full_name ?? "";
      email = profile?.email || user.email || "";
      organizationId = membership?.organization_id ?? null;

      if (organizationId) {
        const { data: org } = await dbClient
          .from("organizations")
          .select("name")
          .eq("id", organizationId)
          .maybeSingle();
        organizationName = org?.name ?? "";
      }
    }

    const { error } = await dbClient.from("software_downloads").insert({
      user_id: user?.id ?? null,
      organization_id: organizationId,
      email,
      full_name: fullName,
      organization_name: organizationName,
      event_type: eventType,
      platform,
      app_version: appVersion,
      source_page: sourcePage,
      user_agent: userAgent,
      ip_address: ip,
      metadata:
        body.metadata && typeof body.metadata === "object" ? body.metadata : {},
    });

    if (error) {
      return NextResponse.json(
        { ok: false, recorded: false, error: error.message },
        { status: 202, headers }
      );
    }

    return NextResponse.json({ ok: true, recorded: true }, { status: 201, headers });
  } catch {
    return NextResponse.json({ ok: false, recorded: false }, { status: 202, headers });
  }
}
