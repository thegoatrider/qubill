import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { getAppConfig, isRazorpayConfigured } from "@/lib/config";
import { renderEmailLayout, sendTransactionalEmail } from "@/lib/email";
import { formatPaise, generateInvoiceNumber } from "@/lib/gst";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  addBillingCycleDuration,
  fetchRazorpayOrder,
  getRazorpayCredentials,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BillingCycle } from "@/lib/types";

interface VerifyPaymentBody {
  organizationId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
}

/**
 * Verifies a Razorpay payment strictly server-side using HMAC-SHA256 signature
 * verification and Razorpay Orders API before activating subscription, license,
 * and GST invoice.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`billing-verify:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      { error: "Online payments are temporarily unavailable." },
      { status: 503 }
    );
  }

  let body: VerifyPaymentBody;
  try {
    body = (await request.json()) as VerifyPaymentBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId = body.organizationId?.trim();
  const razorpayOrderId = body.razorpayOrderId?.trim();
  const razorpayPaymentId = body.razorpayPaymentId?.trim();
  const razorpaySignature = body.razorpaySignature?.trim();

  if (
    !organizationId ||
    !razorpayOrderId ||
    !razorpayPaymentId ||
    !razorpaySignature
  ) {
    return NextResponse.json(
      { error: "Missing payment verification details." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { keySecret } = getRazorpayCredentials();
    const signatureValid = verifyRazorpayPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
      secretKey: keySecret,
    });

    if (!signatureValid) {
      return NextResponse.json(
        { error: "Payment signature verification failed." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: paymentRow } = await admin
      .from("payments")
      .select("*")
      .eq("razorpay_order_id", razorpayOrderId)
      .eq("organization_id", organizationId)
      .single();

    if (!paymentRow) {
      return NextResponse.json(
        { error: "Payment order record not found." },
        { status: 404 }
      );
    }

    if (paymentRow.status === "captured") {
      return NextResponse.json({ ok: true, alreadyProcessed: true });
    }

    // Confirm order status directly with Razorpay API
    const rzpOrder = await fetchRazorpayOrder(razorpayOrderId);
    if (rzpOrder.status !== "paid" && rzpOrder.amount_paid < paymentRow.amount_paise) {
      return NextResponse.json(
        { error: "Payment has not been completed yet." },
        { status: 409 }
      );
    }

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
        .eq("id", organizationId)
        .single(),
      admin
        .from("subscriptions")
        .select("id, plan_slug, status, current_period_end")
        .eq("organization_id", organizationId)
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
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: razorpaySignature,
        status: "captured",
        paid_at: now.toISOString(),
      })
      .eq("id", paymentRow.id);

    const { data: updatedSub } = await admin
      .from("subscriptions")
      .upsert(
        {
          organization_id: organizationId,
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
        .eq("id", organizationId);
    }

    await admin
      .from("trials")
      .update({ status: "converted" })
      .eq("organization_id", organizationId);

    await admin
      .from("licenses")
      .upsert(
        {
          organization_id: organizationId,
          subscription_id: updatedSub?.id ?? null,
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
    const { data: invoice } = await admin
      .from("invoices")
      .upsert(
        {
          organization_id: organizationId,
          payment_id: paymentRow.id,
          subscription_id: updatedSub?.id ?? null,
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
      )
      .select("id, invoice_number")
      .single();

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "billing.razorpay_payment_verified",
      resourceType: "subscription",
      resourceId: updatedSub?.id ?? null,
      metadata: {
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        invoice_number: invoice?.invoice_number ?? invoiceNumber,
        amount_paise: paymentRow.amount_paise,
      },
      ipAddress: ip,
    });

    const recipient = org?.billing_email || user.email;
    if (recipient) {
      const { appName, siteUrl } = getAppConfig();
      await sendTransactionalEmail({
        organizationId,
        userId: user.id,
        to: recipient,
        templateKey: "payment_confirmation",
        dedupeKey: `payment_confirmed:${razorpayPaymentId}`,
        subject: `Payment confirmed — ${appName} invoice ${invoice?.invoice_number ?? invoiceNumber}`,
        html: renderEmailLayout({
          heading: "Your subscription is active",
          bodyHtml: `<p>Thank you! We confirmed your payment of <strong>${formatPaise(paymentRow.amount_paise, paymentRow.currency)}</strong> for the <strong>${plan?.name ?? "Plan"} (${cycle})</strong>.</p><p>Invoice number: <strong>${invoice?.invoice_number ?? invoiceNumber}</strong>. Your paid license is active through ${periodEnd.toDateString()}.</p>`,
          ctaLabel: "View Subscription & Invoice",
          ctaUrl: `${siteUrl}/dashboard/subscription`,
        }),
      });
    }

    return NextResponse.json({
      ok: true,
      invoiceNumber: invoice?.invoice_number ?? invoiceNumber,
      periodEnd: periodEnd.toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Verification failed" },
      { status: 500 }
    );
  }
}
