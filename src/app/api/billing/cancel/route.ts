import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { getAppConfig } from "@/lib/config";
import { renderEmailLayout, sendTransactionalEmail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let organizationId: string | undefined;
  try {
    const body = (await request.json()) as { organizationId?: string };
    organizationId = body.organizationId?.trim();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!organizationId) {
    return NextResponse.json(
      { error: "organizationId is required." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const admin = createAdminClient();
    const nowIso = new Date().toISOString();

    const { data: sub, error } = await admin
      .from("subscriptions")
      .update({
        cancel_at_period_end: true,
        cancelled_at: nowIso,
      })
      .eq("organization_id", organizationId)
      .select("id, current_period_end")
      .single();

    if (error || !sub) {
      return NextResponse.json(
        { error: error?.message || "Subscription not found" },
        { status: 404 }
      );
    }

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "subscription.cancel_scheduled",
      resourceType: "subscription",
      resourceId: sub.id,
      metadata: { current_period_end: sub.current_period_end },
    });

    if (user.email) {
      const { appName, siteUrl } = getAppConfig();
      await sendTransactionalEmail({
        organizationId,
        userId: user.id,
        to: user.email,
        templateKey: "subscription_cancelled",
        dedupeKey: `sub_cancelled:${sub.id}:${nowIso.slice(0, 10)}`,
        subject: `Cancellation confirmed — ${appName}`,
        html: renderEmailLayout({
          heading: "Subscription cancellation scheduled",
          bodyHtml: `<p>Your subscription will not renew after <strong>${new Date(sub.current_period_end).toDateString()}</strong>. You retain full access until then, and you can always export your historical records.</p>`,
          ctaLabel: "Manage Subscription",
          ctaUrl: `${siteUrl}/dashboard/subscription`,
        }),
      });
    }

    return NextResponse.json({ ok: true, cancelAtPeriodEnd: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cancellation failed" },
      { status: 500 }
    );
  }
}
