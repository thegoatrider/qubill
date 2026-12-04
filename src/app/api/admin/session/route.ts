import { NextResponse } from "next/server";
import { getRequestUser, requirePlatformAdmin } from "@/lib/auth-server";

/**
 * Verifies whether the current Supabase Auth session belongs to a verified
 * platform administrator (`profiles.is_platform_admin = true`).
 */
export async function GET(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { authenticated: false, isPlatformAdmin: false, email: null },
      { status: 401 }
    );
  }

  const adminCtx = await requirePlatformAdmin(request);
  if (!adminCtx) {
    return NextResponse.json(
      {
        authenticated: true,
        isPlatformAdmin: false,
        email: user.email ?? null,
      },
      { status: 403 }
    );
  }

  return NextResponse.json({
    authenticated: true,
    isPlatformAdmin: true,
    email: adminCtx.user.email ?? adminCtx.profile.email,
    fullName: adminCtx.profile.full_name,
  });
}
