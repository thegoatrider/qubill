import { getAppConfig, isResendConfigured } from "./config.ts";
import { createAdminClient } from "./supabase/admin.ts";

export type EmailTemplateKey =
  | "welcome"
  | "trial_activated"
  | "trial_reminder_day_1"
  | "trial_reminder_day_30"
  | "trial_reminder_day_50"
  | "trial_reminder_day_58"
  | "trial_expired"
  | "payment_confirmation"
  | "invoice_delivery"
  | "payment_failed"
  | "subscription_expired"
  | "subscription_cancelled";

export interface SendTransactionalEmailInput {
  organizationId?: string | null;
  userId?: string | null;
  to: string;
  templateKey: EmailTemplateKey;
  dedupeKey: string;
  subject: string;
  html: string;
  metadata?: Record<string, unknown>;
}

export interface SendEmailResult {
  status: "sent" | "skipped" | "duplicate" | "failed";
  providerMessageId?: string;
  reason?: string;
}

export function buildTrialReminderDedupeKey(
  organizationId: string,
  milestone: "day_1" | "day_30" | "day_50" | "day_58" | "expired"
): string {
  return `trial_reminder:${organizationId}:${milestone}`;
}

export function determineTrialReminderMilestone(
  trialStartedAtIso: string,
  trialEndsAtIso: string,
  now: Date = new Date()
): "day_1" | "day_30" | "day_50" | "day_58" | "expired" | null {
  const msPerDay = 86400000;
  const startMs = new Date(trialStartedAtIso).getTime();
  const endMs = new Date(trialEndsAtIso).getTime();
  const nowMs = now.getTime();

  if (nowMs >= endMs) {
    return "expired";
  }

  const elapsedDays = Math.floor((nowMs - startMs) / msPerDay);
  if (elapsedDays >= 58) return "day_58";
  if (elapsedDays >= 50) return "day_50";
  if (elapsedDays >= 30) return "day_30";
  if (elapsedDays >= 1) return "day_1";
  return null;
}

export function renderEmailLayout(params: {
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
}): string {
  const { appName, companyName, supportEmail } = getAppConfig();
  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin:24px 0;"><a href="${params.ctaUrl}" style="background:#059669;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">${params.ctaLabel}</a></p>`
      : "";

  return `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <p style="font-weight:700;font-size:18px;color:#059669;margin:0 0 16px;">${appName}</p>
      <h1 style="font-size:22px;margin:0 0 12px;color:#0f172a;">${params.heading}</h1>
      <div style="font-size:14px;line-height:1.6;color:#334155;">${params.bodyHtml}</div>
      ${ctaBlock}
      <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 16px;" />
      <p style="font-size:12px;color:#64748b;margin:0;">${companyName} · Need help? Reply to ${supportEmail}</p>
    </div>
  `.trim();
}

/**
 * Idempotent transactional email dispatcher backed by Resend and `email_notifications`.
 * Deduplicates on `dedupe_key` so retries/crons never send duplicate emails.
 */
export async function sendTransactionalEmail(
  input: SendTransactionalEmailInput
): Promise<SendEmailResult> {
  const from =
    process.env.EMAIL_FROM?.trim() ||
    `${getAppConfig().appName} <no-reply@example.com>`;

  let adminClient: ReturnType<typeof createAdminClient> | null = null;
  try {
    adminClient = createAdminClient();
  } catch {
    adminClient = null;
  }

  // Reserve dedupe key first to prevent duplicate sends across concurrent requests
  if (adminClient) {
    const { error: insertErr } = await adminClient
      .from("email_notifications")
      .insert({
        organization_id: input.organizationId ?? null,
        user_id: input.userId ?? null,
        recipient_email: input.to,
        template_key: input.templateKey,
        dedupe_key: input.dedupeKey,
        subject: input.subject,
        status: isResendConfigured() ? "queued" : "skipped",
        error_message: isResendConfigured()
          ? null
          : "RESEND_API_KEY not configured",
        metadata: input.metadata ?? {},
      });

    if (insertErr) {
      if (insertErr.code === "23505") {
        return { status: "duplicate", reason: "already_logged" };
      }
    }
  }

  if (!isResendConfigured()) {
    return { status: "skipped", reason: "RESEND_API_KEY not configured" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      if (adminClient) {
        await adminClient
          .from("email_notifications")
          .update({ status: "failed", error_message: errText.slice(0, 500) })
          .eq("dedupe_key", input.dedupeKey);
      }
      return { status: "failed", reason: errText };
    }

    const data = (await response.json()) as { id?: string };
    if (adminClient) {
      await adminClient
        .from("email_notifications")
        .update({
          status: "sent",
          provider_message_id: data.id ?? null,
          sent_at: new Date().toISOString(),
        })
        .eq("dedupe_key", input.dedupeKey);
    }

    return { status: "sent", providerMessageId: data.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown email error";
    if (adminClient) {
      await adminClient
        .from("email_notifications")
        .update({ status: "failed", error_message: message })
        .eq("dedupe_key", input.dedupeKey);
    }
    return { status: "failed", reason: message };
  }
}
