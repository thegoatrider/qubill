import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Lightweight same-origin session probe used by NavbarAuthMenu so public
 * marketing pages remain fast while displaying the Profile dropdown for
 * signed-in customers and platform admins.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store, max-age=0" };

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ authenticated: false, user: null }, { headers });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ authenticated: false, user: null }, { headers });
    }

    const [{ data: profile }, { data: membership }] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, email, is_platform_admin")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

    let organizationName = "";
    if (membership?.organization_id) {
      const { data: org } = await supabase
        .from("organizations")
        .select("name")
        .eq("id", membership.organization_id)
        .maybeSingle();
      organizationName = org?.name ?? "";
    }

    return NextResponse.json(
      {
        authenticated: true,
        user: {
          id: user.id,
          email: profile?.email || user.email || "",
          fullName: profile?.full_name || "",
          organizationName,
          isPlatformAdmin: Boolean(profile?.is_platform_admin),
        },
      },
      { headers }
    );
  } catch {
    return NextResponse.json({ authenticated: false, user: null }, { headers });
  }
}
