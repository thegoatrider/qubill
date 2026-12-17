import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getAppConfig } from "@/lib/config";
import { renderEmailLayout, sendTransactionalEmail } from "@/lib/email";
import { formatPaise, generateInvoiceNumber } from "@/lib/gst";
import {
  addBillingCycleDuration,
  verifyRazorpayWebhookSignature,
} from "@/lib/razorpay";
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
        status?: string;
        error_description?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
        notes?: Record<string, string>;
      };
    };
  };
}

/**
 * Razorpay Webhook Handler (`POST /api/webhooks/razorpay`):
 * - Verifies `x-razorpay-signature` over raw request body
 * - Deduplicates deliveries via `public.webhook_events.event_id`
 * - Activates subscription, GST invoice, and paid license on `payment.captured` / `order.paid`
 */
export async function POST(request: Request) {
  const secretKey = (
    process.env.RAZORPAY_WEBHOOK_SECRET ??
    process.env.RAZORPAY_KEY_SECRET ??
    ""
  ).trim();

  if (!secretKey || secretKey.includes("REPLACE_ME")) {
    return NextResponse.json(
      { error: "Webhook secret is not configured" },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  const valid = verifyRazorpayWebhookSignature({
    signature,
    rawBody,
    secretKey,
  });

  if (!valid) {
    return NextResponse.json(
      { error: "Invalid Razorpay webhook signature" },
      { status: 401 }
    );
  }

  let payload: RazorpayWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const eventType = payload.event || "unknown";
  const paymentEntity = payload.payload?.payment?.entity;
  const orderEntity = payload.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id;
  const razorpayPaymentId = paymentEntity?.id;

  const eventId =
    request.headers.get("x-razorpay-event-id")?.trim() ||
    `${eventType}:${razorpayPaymentId || razorpayOrderId || Date.now()}`;

  try {
    const admin = createAdminClient();

    const { error: dedupeErr } = await admin.from("webhook_events").insert({
      provider: "razorpay",
      event_id: eventId,
      event_type: eventType,
      status: "processed",
      payload: payload as unknown as Record<string, unknown>,
    });

    if (dedupeErr?.code === "23505") {
      return NextResponse.json({ ok: true, deduplicated: true });
    }

    if (
      (eventType === "payment.captured" || eventType === "order.paid") &&
      razorpayOrderId
    ) {
      const { data: paymentRow } = await admin
        .from("payments")
        .select("*")
        .eq("razorpay_order_id", razorpayOrderId)
        .maybeSingle();

      if (paymentRow && paymentRow.status !== "captured") {
        const now = new Date();
        const cycle = (paymentRow.billing_cycle || "monthly") as BillingCycle;
        const targetPlanSlug = paymentRow.plan_slug || "growth";

        const [{ data: plan }, { data: org }, { data: existingSub }] = await Promise.all([
          admin
            .from("plans")
            .select("id, slug, name, max_outlets, max_devices, gst_rate_percent")
            .eq("slug", targetPlanSlug)
            .single(),
          admin
            .from("organizations")
            .select("id, name, billing_email, gstin")
            .eq("id", paymentRow.organization_id)
            .single(),
          admin
            .from("subscriptions")
            .select("id, plan_slug, status, current_period_end")
            .eq("organization_id", paymentRow.organization_id)
            .maybeSingle(),
        ]);

        const existingEndMs = existingSub?.current_period_end
          ? new Date(existingSub.current_period_end).getTime()
          : 0;
        const isRenewingSameActivePlan =
          existingSub?.status === "active" &&
          existingSub.plan_slug === targetPlanSlug &&
          Number.isFinite(existingEndMs) &&
          existingEndMs > now.getTime();
        const periodStart = isRenewingSameActivePlan
          ? new Date(existingEndMs)
          : now;
        const periodEnd = addBillingCycleDuration(periodStart, cycle);

        await admin
          .from("payments")
          .update({
            razorpay_payment_id: razorpayPaymentId || `rzp_${razorpayOrderId}`,
            status: "captured",
            paid_at: now.toISOString(),
            webhook_event_id: eventId,
          })
          .eq("id", paymentRow.id);

        const { data: sub } = await admin
          .from("subscriptions")
          .upsert(
            {
              organization_id: paymentRow.organization_id,
              plan_id: plan?.id ?? null,
              plan_slug: plan?.slug ?? targetPlanSlug,
              billing_cycle: cycle,
              status: "active",
              current_period_start: now.toISOString(),
              current_period_end: periodEnd.toISOString(),
              cancel_at_period_end: false,
              cancelled_at: null,
            },
            { onConflict: "organization_id" }
          )
          .select("id")
          .single();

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
          .upsert(
            {
              organization_id: paymentRow.organization_id,
              subscription_id: sub?.id ?? null,
              entitlement_type: "paid",
              status: "active",
              max_outlets: plan?.max_outlets ?? 3,
              max_devices: plan?.max_devices ?? 6,
              grace_period_days: 0,
              issued_at: now.toISOString(),
              expires_at: periodEnd.toISOString(),
            },
            { onConflict: "organization_id" }
          );

        const meta = (paymentRow.metadata ?? {}) as Record<string, number>;
        const invoiceNumber = generateInvoiceNumber(now);
        await admin.from("invoices").upsert(
          {
            organization_id: paymentRow.organization_id,
            payment_id: paymentRow.id,
            subscription_id: sub?.id ?? null,
            invoice_number: invoiceNumber,
            status: "paid",
            currency: paymentRow.currency || "INR",
            subtotal_paise: paymentRow.subtotal_paise,
            gst_rate_percent: Number(
              meta.gst_rate_percent ?? plan?.gst_rate_percent ?? 18
            ),
            cgst_paise: Number(meta.cgst_paise ?? 0),
            sgst_paise: Number(meta.sgst_paise ?? 0),
            igst_paise: Number(meta.igst_paise ?? 0),
            tax_paise: paymentRow.tax_paise,
            total_paise: paymentRow.amount_paise,
            buyer_name: org?.name ?? "",
            buyer_gstin: org?.gstin ?? "",
            line_items: [
              {
                description: `${plan?.name ?? "Subscription"} (${cycle})`,
                subtotal_paise: paymentRow.subtotal_paise,
                tax_paise: paymentRow.tax_paise,
                total_paise: paymentRow.amount_paise,
              },
            ],
            issued_at: now.toISOString(),
            paid_at: now.toISOString(),
          },
          { onConflict: "payment_id" }
        );

        await recordAuditLog({
          organizationId: paymentRow.organization_id,
          action: "webhook.razorpay_payment_captured",
          resourceType: "payment",
          resourceId: paymentRow.id,
          metadata: { event_id: eventId, razorpay_payment_id: razorpayPaymentId },
        });

        if (org?.billing_email) {
          const { appName, siteUrl } = getAppConfig();
          await sendTransactionalEmail({
            organizationId: org.id,
            to: org.billing_email,
            templateKey: "payment_confirmation",
            dedupeKey: `payment_confirmed:${razorpayPaymentId || razorpayOrderId}`,
            subject: `Payment confirmed — ${appName} (${invoiceNumber})`,
            html: renderEmailLayout({
              heading: "Payment received",
              bodyHtml: `<p>Your payment of <strong>${formatPaise(paymentRow.amount_paise, paymentRow.currency)}</strong> was confirmed. Invoice <strong>${invoiceNumber}</strong> is now available in your dashboard.</p>`,
              ctaLabel: "View Invoice",
              ctaUrl: `${siteUrl}/dashboard/subscription`,
            }),
          });
        }
      }
    }

    if (eventType === "payment.failed" && razorpayOrderId) {
      await admin
        .from("payments")
        .update({
          status: "failed",
          failure_reason:
            paymentEntity?.error_description || "Payment failed at gateway",
          webhook_event_id: eventId,
        })
        .eq("razorpay_order_id", razorpayOrderId)
        .eq("status", "created");
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}
