import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const upstreamError = searchParams.get("error");
  const next = searchParams.get("next") ?? "/dashboard";
  const safeNext =
    next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (safeNext !== "/reset-password") {
        await supabase.rpc("provision_owner_workspace");
      }
      return NextResponse.redirect(`${origin}${safeNext}`);
    }

    // Supabase only issues `?code=...` after confirming the user's email.
    // When the user opens the verification link on a different device or
    // in-app browser (e.g. Gmail on Android), the PKCE code_verifier cookie
    // from the signup browser is absent, so exchangeCodeForSession fails even
    // though the email is now verified. Send them to /login with a success banner.
    if (!upstreamError && safeNext !== "/reset-password") {
      return NextResponse.redirect(`${origin}/login?verified=1`);
    }
  }

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    if (!error) {
      if (type !== "recovery" && safeNext !== "/reset-password") {
        await supabase.rpc("provision_owner_workspace");
      }
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=verification_failed`);
}
