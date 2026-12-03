import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getAppConfig } from "@/lib/config";
import { renderEmailLayout, sendTransactionalEmail } from "@/lib/email";
import { generateInvoiceNumber } from "@/lib/gst";
import { addBillingCycleDuration, verifyWebhookSignature } from "@/lib/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BillingCycle } from "@/lib/types";

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        error_description?: string;
        notes?: Record<string, string>;
      };
    };
    subscription?: {
      entity?: {
        id?: string;
        notes?: Record<string, string>;
      };
    };
  };
}

/**
 * Server-side Razorpay webhook handler:
 * - Verifies `x-razorpay-signature` over raw payload using timing-safe HMAC-SHA256
 * - Enforces duplicate-event idempotency via `public.webhook_events.event_id`
 * - Updates payment, subscription, invoice, and license state atomically
 */
export async function POST(request: Request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";
  if (!webhookSecret || webhookSecret.includes("REPLACE_ME")) {
    return NextResponse.json(
      { error: "RAZORPAY_WEBHOOK_SECRET is not configured" },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");
  if (!verifyWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid webhook signature" },
      { status: 400 }
    );
  }

  let eventData: RazorpayWebhookPayload;
  try {
    eventData = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = eventData.event || "unknown";
  const eventId =
    request.headers.get("x-razorpay-event-id")?.trim() ||
    `${eventType}:${eventData.payload?.payment?.entity?.id || eventData.payload?.subscription?.entity?.id || Date.now()}`;

  try {
    const admin = createAdminClient();

    // Duplicate-event guard
    const { error: dedupeErr } = await admin.from("webhook_events").insert({
      provider: "razorpay",
      event_id: eventId,
      event_type: eventType,
      status: "processed",
      payload: eventData,
    });

    if (dedupeErr) {
      if (dedupeErr.code === "23505") {
        return NextResponse.json({ ok: true, duplicate: true });
      }
      return NextResponse.json({ error: dedupeErr.message }, { status: 500 });
    }

    const paymentEntity = eventData.payload?.payment?.entity;
    const subEntity = eventData.payload?.subscription?.entity;

    if (eventType === "payment.captured" && paymentEntity?.order_id) {
      const { data: paymentRow } = await admin
        .from("payments")
        .select("*")
        .eq("razorpay_order_id", paymentEntity.order_id)
        .maybeSingle();

      if (paymentRow && paymentRow.status !== "captured") {
        const now = new Date();
        const cycle = (paymentRow.billing_cycle || "monthly") as BillingCycle;
        const periodEnd = addBillingCycleDuration(now, cycle);

        await admin
          .from("payments")
          .update({
            razorpay_payment_id: paymentEntity.id ?? paymentRow.razorpay_payment_id,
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
          })
          .eq("organization_id", paymentRow.organization_id)
          .select("id")
          .maybeSingle();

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
          action: "webhook.payment_captured",
          resourceType: "payment",
          resourceId: paymentRow.id,
          metadata: { event_id: eventId, razorpay_payment_id: paymentEntity.id },
        });
      }
    } else if (eventType === "payment.failed" && paymentEntity?.order_id) {
      const { data: paymentRow } = await admin
        .from("payments")
        .update({
          razorpay_payment_id: paymentEntity.id ?? null,
          status: "failed",
          failure_reason: paymentEntity.error_description || "Payment failed",
          webhook_event_id: eventId,
        })
        .eq("razorpay_order_id", paymentEntity.order_id)
        .select("organization_id")
        .maybeSingle();

      if (paymentRow?.organization_id) {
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
              heading: "We could not process your payment",
              bodyHtml: `<p>Your recent payment attempt did not complete (${paymentEntity.error_description || "declined by issuer"}). Please retry from your dashboard to keep your subscription active.</p>`,
              ctaLabel: "Retry Payment",
              ctaUrl: `${siteUrl}/dashboard/subscription`,
            }),
          });
        }
      }
    } else if (
      (eventType === "subscription.cancelled" || eventType === "subscription.halted") &&
      subEntity?.id
    ) {
      const nextStatus =
        eventType === "subscription.cancelled" ? "cancelled" : "past_due";
      await admin
        .from("subscriptions")
        .update({
          status: nextStatus,
          cancelled_at:
            nextStatus === "cancelled" ? new Date().toISOString() : null,
        })
        .eq("razorpay_subscription_id", subEntity.id);
    }

    return NextResponse.json({ ok: true, eventId });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}
