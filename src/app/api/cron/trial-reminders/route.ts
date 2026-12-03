import { NextResponse } from "next/server";
import { getAppConfig } from "@/lib/config";
import {
  buildTrialReminderDedupeKey,
  determineTrialReminderMilestone,
  renderEmailLayout,
  sendTransactionalEmail,
  type EmailTemplateKey,
} from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

const MILESTONE_COPY: Record<
  "day_1" | "day_30" | "day_50" | "day_58" | "expired",
  { template: EmailTemplateKey; subject: string; heading: string; body: string }
> = {
  day_1: {
    template: "trial_reminder_day_1",
    subject: "Day 1 of your 60-day free trial — get your counter live",
    heading: "Ready to run your first bill?",
    body: "Open the billing web app and sign in with your website credentials to start billing right away.",
  },
  day_30: {
    template: "trial_reminder_day_30",
    subject: "30 days left on your free trial",
    heading: "Halfway through your 60-day trial",
    body: "You have 30 days left to explore multi-outlet controls, GST reporting, and device licensing.",
  },
  day_50: {
    template: "trial_reminder_day_50",
    subject: "10 days remaining on your free trial",
    heading: "10 days left in your trial",
    body: "Choose a monthly, quarterly, or annual plan anytime in your dashboard so your counters stay uninterrupted.",
  },
  day_58: {
    template: "trial_reminder_day_58",
    subject: "2 days remaining on your free trial",
    heading: "Only 2 days left before trial ends",
    body: "Upgrade via Razorpay in your dashboard to keep billing active. Your historical records always remain exportable.",
  },
  expired: {
    template: "trial_expired",
    subject: "Your 60-day free trial has ended",
    heading: "Your free trial has expired",
    body: "Upgrade your subscription to resume billing on your outlets. You can still export all historical records anytime.",
  },
};

/**
 * Scheduled job endpoint for idempotent trial reminder emails
 * (Day 1, Day 30, Day 50, Day 58, Expiry). Protected by `CRON_SECRET`.
 */
export async function POST(request: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const auth = request.headers.get("authorization");

  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const { data: subs, error } = await admin
      .from("subscriptions")
      .select(
        "id, organization_id, status, trial_started_at, trial_ends_at, organizations(name, billing_email, owner_id)"
      )
      .eq("status", "trialing");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const { appName, siteUrl } = getAppConfig();
    const now = new Date();
    const summary = { checked: subs?.length ?? 0, sent: 0, skipped: 0, duplicates: 0 };

    for (const sub of subs ?? []) {
      const milestone = determineTrialReminderMilestone(
        sub.trial_started_at,
        sub.trial_ends_at,
        now
      );
      if (!milestone) continue;

      if (milestone === "expired") {
        await admin
          .from("subscriptions")
          .update({ status: "expired" })
          .eq("id", sub.id);
      }

      const orgRel = Array.isArray(sub.organizations)
        ? sub.organizations[0]
        : sub.organizations;
      const email = orgRel?.billing_email;
      if (!email) continue;

      const copy = MILESTONE_COPY[milestone];
      const result = await sendTransactionalEmail({
        organizationId: sub.organization_id,
        userId: orgRel?.owner_id ?? null,
        to: email,
        templateKey: copy.template,
        dedupeKey: buildTrialReminderDedupeKey(sub.organization_id, milestone),
        subject: `${copy.subject} | ${appName}`,
        html: renderEmailLayout({
          heading: copy.heading,
          bodyHtml: `<p>${copy.body}</p>`,
          ctaLabel: "Open Subscription Dashboard",
          ctaUrl: `${siteUrl}/dashboard/subscription`,
        }),
      });

      if (result.status === "sent") summary.sent += 1;
      else if (result.status === "duplicate") summary.duplicates += 1;
      else summary.skipped += 1;
    }

    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cron execution failed" },
      { status: 500 }
    );
  }
}
