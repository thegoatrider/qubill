import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getAppConfig } from "@/lib/config";
import { renderEmailLayout, sendTransactionalEmail } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

/**
 * Retry-safe provisioning endpoint called after email verification.
 * Calls `public.provision_owner_workspace()` RPC and idempotently dispatches
 * welcome + 60-day trial activation emails.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`provision:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: orgId, error: rpcError } = await supabase.rpc(
      "provision_owner_workspace"
    );

    if (rpcError) {
      return NextResponse.json(
        { error: rpcError.message },
        { status: 500 }
      );
    }

    await recordAuditLog({
      actorUserId: user.id,
      organizationId: typeof orgId === "string" ? orgId : null,
      action: "workspace.provisioned",
      resourceType: "organization",
      resourceId: typeof orgId === "string" ? orgId : null,
      ipAddress: ip,
    });

    if (user.email) {
      const { appName, siteUrl } = getAppConfig();
      await sendTransactionalEmail({
        organizationId: typeof orgId === "string" ? orgId : null,
        userId: user.id,
        to: user.email,
        templateKey: "welcome",
        dedupeKey: `welcome:${user.id}`,
        subject: `Welcome to ${appName} — your 60-day free trial is active`,
        html: renderEmailLayout({
          heading: `Welcome to ${appName}!`,
          bodyHtml: `<p>Your restaurant organization, primary outlet, and <strong>60-day free trial</strong> are now active.</p><p>Sign in to the billing web app using the exact same email and password you registered with on our website.</p>`,
          ctaLabel: "Open Owner Dashboard",
          ctaUrl: `${siteUrl}/dashboard`,
        }),
      });
    }

    return NextResponse.json({ ok: true, organizationId: orgId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Provisioning failed" },
      { status: 500 }
    );
  }
}
