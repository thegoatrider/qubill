import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import {
  addBillingCycleDuration,
  verifyCashfreeWebhookSignature,
} from "@/lib/cashfree";
import { getAppConfig } from "@/lib/config";
import { renderEmailLayout, sendTransactionalEmail } from "@/lib/email";
import { generateInvoiceNumber } from "@/lib/gst";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BillingCycle } from "@/lib/types";

interface CashfreeWebhookPayload {
  type?: string;
  event_time?: string;
  data?: {
    order?: {
      order_id?: string;
      order_amount?: number;
      order_currency?: string;
      order_tags?: Record<string, string>;
    };
    payment?: {
      cf_payment_id?: string | number;
      payment_status?: string;
      payment_amount?: number;
      payment_currency?: string;
      payment_message?: string;
    };
    error_details?: {
      error_description?: string;
      error_reason?: string;
    };
    subscription_details?: {
      subscription_id?: string;
      subscription_status?: string;
    };
  };
}

/**
 * Cashfree Payment Gateway Webhook Handler (`POST /api/webhooks/cashfree`):
 * - Captures exact raw request body string (never re-serialized)
 * - Verifies `x-webhook-signature` = Base64(HMAC-SHA256(x-webhook-timestamp + rawBody, secret))
 * - Rejects stale timestamps (>5 min replay window)
 * - Deduplicates deliveries via `public.webhook_events.event_id`
 * - Activates subscription, GST invoice, and paid license on `PAYMENT_SUCCESS_WEBHOOK`
 */
export async function POST(request: Request) {
  const secretKey =
    process.env.CASHFREE_WEBHOOK_SECRET?.trim() ||
    process.env.CASHFREE_CLIENT_SECRET?.trim() ||
    "";

  if (
    !secretKey ||
    secretKey.includes("CF_SANDBOX_CLIENT_SECRET") ||
    secretKey.includes("REPLACE_ME")
  ) {
    return NextResponse.json(
      { error: "CASHFREE_CLIENT_SECRET / CASHFREE_WEBHOOK_SECRET is not configured" },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const timestamp = request.headers.get("x-webhook-timestamp");
  const signature = request.headers.get("x-webhook-signature");

  const valid = verifyCashfreeWebhookSignature({
    timestamp,
    signature,
    rawBody,
    secretKey,
  });

  if (!valid) {
    return NextResponse.json(
      { error: "Invalid Cashfree webhook signature" },
      { status: 401 }
    );
  }

  let payload: CashfreeWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as CashfreeWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = payload.type || "UNKNOWN";
  const orderId = payload.data?.order?.order_id;
  const cfPaymentId = payload.data?.payment?.cf_payment_id
    ? String(payload.data.payment.cf_payment_id)
    : undefined;
  const subId = payload.data?.subscription_details?.subscription_id;

  const eventId =
    request.headers.get("x-idempotency-key")?.trim() ||
    `${eventType}:${cfPaymentId || orderId || subId || timestamp || Date.now()}`;

  try {
    const admin = createAdminClient();

    // Duplicate-delivery guard
    const { error: dedupeErr } = await admin.from("webhook_events").insert({
      provider: "cashfree",
      event_id: eventId,
      event_type: eventType,
      status: "processed",
      payload,
    });

    if (dedupeErr) {
      if (dedupeErr.code === "23505") {
        return NextResponse.json({ ok: true, duplicate: true });
      }
      return NextResponse.json({ error: dedupeErr.message }, { status: 500 });
    }

    if (eventType === "PAYMENT_SUCCESS_WEBHOOK" && orderId) {
      const { data: paymentRow } = await admin
        .from("payments")
        .select("*")
        .eq("cashfree_order_id", orderId)
        .maybeSingle();

      if (paymentRow && paymentRow.status !== "captured") {
        const now = new Date();
        const cycle = (paymentRow.billing_cycle || "monthly") as BillingCycle;
        const periodEnd = addBillingCycleDuration(now, cycle);

        await admin
          .from("payments")
          .update({
            cashfree_payment_id: cfPaymentId ?? paymentRow.cashfree_payment_id,
            status: "captured",
            webhook_event_id: eventId,
            paid_at: now.toISOString(),
          })
          .eq("id", paymentRow.id);

        const { data: plan } = await admin
          .from("plans")
          .select("id, slug, name, max_outlets, max_devices, gst_rate_percent")
          .eq("slug", paymentRow.plan_slug || "growth")
          .maybeSingle();

        const { data: sub } = await admin
          .from("subscriptions")
          .update({
            plan_id: plan?.id ?? null,
            plan_slug: plan?.slug ?? paymentRow.plan_slug ?? "growth",
            billing_cycle: cycle,
            status: "active",
            current_period_start: now.toISOString(),
            current_period_end: periodEnd.toISOString(),
            cancel_at_period_end: false,
            cancelled_at: null,
          })
          .eq("organization_id", paymentRow.organization_id)
          .select("id")
          .maybeSingle();

        if (plan) {
          await admin
            .from("organizations")
            .update({
              max_outlets: plan.max_outlets,
              max_devices: plan.max_devices,
            })
            .eq("id", paymentRow.organization_id);
        }

        await admin
          .from("trials")
          .update({ status: "converted" })
          .eq("organization_id", paymentRow.organization_id);

        await admin
          .from("licenses")
          .update({
            subscription_id: sub?.id ?? null,
            entitlement_type: "paid",
            status: "active",
            max_outlets: plan?.max_outlets ?? 3,
            max_devices: plan?.max_devices ?? 6,
            issued_at: now.toISOString(),
            expires_at: periodEnd.toISOString(),
          })
          .eq("organization_id", paymentRow.organization_id);

        const meta = (paymentRow.metadata ?? {}) as Record<string, number>;
        await admin.from("invoices").upsert(
          {
            organization_id: paymentRow.organization_id,
            payment_id: paymentRow.id,
            subscription_id: sub?.id ?? null,
            invoice_number: generateInvoiceNumber(now),
            status: "paid",
            currency: paymentRow.currency || "INR",
            subtotal_paise: paymentRow.subtotal_paise,
            gst_rate_percent: Number(meta.gst_rate_percent ?? 18),
            cgst_paise: Number(meta.cgst_paise ?? 0),
            sgst_paise: Number(meta.sgst_paise ?? 0),
            igst_paise: Number(meta.igst_paise ?? 0),
            tax_paise: paymentRow.tax_paise,
            total_paise: paymentRow.amount_paise,
            issued_at: now.toISOString(),
            paid_at: now.toISOString(),
          },
          { onConflict: "payment_id" }
        );

        await recordAuditLog({
          organizationId: paymentRow.organization_id,
          action: "webhook.cashfree_payment_success",
          resourceType: "payment",
          resourceId: paymentRow.id,
          metadata: {
            event_id: eventId,
            cashfree_order_id: orderId,
            cashfree_payment_id: cfPaymentId,
          },
        });
      }
    } else if (
      (eventType === "PAYMENT_FAILED_WEBHOOK" ||
        eventType === "PAYMENT_USER_DROPPED_WEBHOOK") &&
      orderId
    ) {
      const reason =
        payload.data?.error_details?.error_description ||
        payload.data?.payment?.payment_message ||
        eventType;

      const { data: paymentRow } = await admin
        .from("payments")
        .update({
          cashfree_payment_id: cfPaymentId ?? null,
          status: "failed",
          failure_reason: reason,
          webhook_event_id: eventId,
        })
        .eq("cashfree_order_id", orderId)
        .select("organization_id")
        .maybeSingle();

      if (paymentRow?.organization_id && eventType === "PAYMENT_FAILED_WEBHOOK") {
        const { data: org } = await admin
          .from("organizations")
          .select("billing_email")
          .eq("id", paymentRow.organization_id)
          .maybeSingle();

        if (org?.billing_email) {
          const { appName, siteUrl } = getAppConfig();
          await sendTransactionalEmail({
            organizationId: paymentRow.organization_id,
            to: org.billing_email,
            templateKey: "payment_failed",
            dedupeKey: `payment_failed:${eventId}`,
            subject: `Payment failed — action needed for ${appName}`,
            html: renderEmailLayout({
              heading: "We could not complete your payment",
              bodyHtml: `<p>Your recent Cashfree payment attempt did not complete (${reason}). Please retry from your dashboard to activate or renew your subscription.</p>`,
              ctaLabel: "Retry Payment",
              ctaUrl: `${siteUrl}/dashboard/subscription`,
            }),
          });
        }
      }
    } else if (
      (eventType === "SUBSCRIPTION_STATUS_CHANGED" ||
        eventType === "SUBSCRIPTION_CANCELLED") &&
      subId
    ) {
      const rawStatus =
        payload.data?.subscription_details?.subscription_status?.toUpperCase() ||
        "";
      const nextStatus =
        eventType === "SUBSCRIPTION_CANCELLED" || rawStatus === "CANCELLED"
          ? "cancelled"
          : rawStatus === "ON_HOLD" || rawStatus === "BANK_APPROVAL_PENDING"
            ? "past_due"
            : rawStatus === "ACTIVE"
              ? "active"
              : null;

      if (nextStatus) {
        await admin
          .from("subscriptions")
          .update({
            status: nextStatus,
            cancelled_at:
              nextStatus === "cancelled" ? new Date().toISOString() : null,
          })
          .eq("cashfree_subscription_id", subId);
      }
    }

    return NextResponse.json({ ok: true, eventId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}
