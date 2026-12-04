import { NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { createCashfreeOrder } from "@/lib/cashfree";
import {
  getAppConfig,
  isCashfreeConfigured,
  isCashfreeProductionMode,
} from "@/lib/config";
import { calculateGstPaise } from "@/lib/gst";
import { getCyclePriceSummary } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BillingCycle } from "@/lib/types";

interface CreateOrderBody {
  organizationId?: string;
  planSlug?: string;
  billingCycle?: BillingCycle;
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`billing-order:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isCashfreeConfigured()) {
    return NextResponse.json(
      {
        error:
          "Cashfree credentials (CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET) are not configured on the server yet.",
        code: "CASHFREE_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  let body: CreateOrderBody;
  try {
    body = (await request.json()) as CreateOrderBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const organizationId = body.organizationId?.trim();
  const planSlug = body.planSlug?.trim();
  const billingCycle = body.billingCycle;

  if (
    !organizationId ||
    !planSlug ||
    !billingCycle ||
    !["monthly", "quarterly", "annual"].includes(billingCycle)
  ) {
    return NextResponse.json(
      { error: "organizationId, planSlug, and valid billingCycle are required." },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (!membership.isMember) {
      return NextResponse.json(
        { error: "Only organization owners or admins can initiate billing." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const [{ data: plan }, { data: org }, { data: sub }, { data: profile }] =
      await Promise.all([
        admin
          .from("plans")
          .select(
            "id, slug, name, currency, monthly_price, quarterly_price, annual_price, gst_rate_percent"
          )
          .eq("slug", planSlug)
          .eq("is_active", true)
          .single(),
        admin
          .from("organizations")
          .select("id, name, billing_email, phone, state_code, gstin")
          .eq("id", organizationId)
          .single(),
        admin
          .from("subscriptions")
          .select("id")
          .eq("organization_id", organizationId)
          .maybeSingle(),
        admin
          .from("profiles")
          .select("full_name, phone")
          .eq("id", user.id)
          .maybeSingle(),
      ]);

    if (!plan || !org) {
      return NextResponse.json(
        { error: "Selected plan or organization not found." },
        { status: 404 }
      );
    }

    const { sellerStateCode, gstRatePercent, siteUrl } = getAppConfig();
    const requestOrigin = new URL(request.url).origin || siteUrl;
    const priceSummary = getCyclePriceSummary(plan, billingCycle);
    const gst = calculateGstPaise(
      priceSummary.totalPrice,
      Number(plan.gst_rate_percent ?? gstRatePercent),
      sellerStateCode,
      org.state_code || sellerStateCode
    );

    const orderId = `qb_${organizationId.slice(0, 8)}_${Date.now()}`;
    const order = await createCashfreeOrder({
      orderId,
      amountPaise: gst.totalPaise,
      currency: plan.currency || "INR",
      customerId: user.id,
      customerName: profile?.full_name || org.name,
      customerEmail: org.billing_email || user.email || "owner@example.com",
      customerPhone: profile?.phone || org.phone || "9999999999",
      returnUrl: `${requestOrigin}/dashboard/subscription?order_id={order_id}`,
      notifyUrl: `${requestOrigin}/api/webhooks/cashfree`,
      orderNote: `${plan.name} (${billingCycle}) — ${org.name}`,
      orderTags: {
        organization_id: organizationId,
        plan_slug: plan.slug,
        billing_cycle: billingCycle,
      },
    });

    const { data: paymentRow, error: payErr } = await admin
      .from("payments")
      .insert({
        organization_id: organizationId,
        subscription_id: sub?.id ?? null,
        plan_slug: plan.slug,
        billing_cycle: billingCycle,
        provider: "cashfree",
        cashfree_order_id: order.order_id,
        cashfree_cf_order_id: String(order.cf_order_id),
        cashfree_payment_session_id: order.payment_session_id,
        currency: order.order_currency || "INR",
        subtotal_paise: gst.subtotalPaise,
        tax_paise: gst.taxPaise,
        amount_paise: gst.totalPaise,
        status: "created",
        metadata: {
          cgst_paise: gst.cgstPaise,
          sgst_paise: gst.sgstPaise,
          igst_paise: gst.igstPaise,
          gst_rate_percent: gst.gstRatePercent,
        },
      })
      .select("id")
      .single();

    if (payErr) {
      return NextResponse.json({ error: payErr.message }, { status: 500 });
    }

    await recordAuditLog({
      actorUserId: user.id,
      organizationId,
      action: "billing.cashfree_order_created",
      resourceType: "payment",
      resourceId: paymentRow.id,
      metadata: {
        cashfree_order_id: order.order_id,
        cf_order_id: order.cf_order_id,
        plan_slug: plan.slug,
        billing_cycle: billingCycle,
        amount_paise: gst.totalPaise,
      },
      ipAddress: ip,
    });

    return NextResponse.json({
      orderId: order.order_id,
      cfOrderId: order.cf_order_id,
      paymentSessionId: order.payment_session_id,
      mode: isCashfreeProductionMode() ? "production" : "sandbox",
      amountPaise: gst.totalPaise,
      currency: order.order_currency || "INR",
      planName: plan.name,
      organizationName: org.name,
      gst,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Order creation failed" },
      { status: 500 }
    );
  }
}
