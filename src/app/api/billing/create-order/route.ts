import { NextResponse } from "next/server";
import { PRICING_PLANS } from "@/config/pricing";
import { recordAuditLog } from "@/lib/audit";
import { getRequestUser, verifyOrgMembership } from "@/lib/auth-server";
import { getAppConfig, isRazorpayConfigured } from "@/lib/config";
import { calculateGstPaise } from "@/lib/gst";
import { getCyclePriceSummary } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { createRazorpayOrder, getRazorpayCredentials } from "@/lib/razorpay";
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

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      {
        error:
          "Online payments are temporarily unavailable. Please contact support to activate your plan.",
        code: "PAYMENTS_UNAVAILABLE",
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
    !["quarterly", "semi_annual", "annual"].includes(billingCycle)
  ) {
    return NextResponse.json(
      {
        error:
          "organizationId, planSlug, and valid billingCycle (quarterly, semi_annual, annual) are required.",
      },
      { status: 400 }
    );
  }

  try {
    const membership = await verifyOrgMembership(user.id, organizationId, true);
    if (membership.serviceRoleError) {
      return NextResponse.json(
        {
          error:
            "Server configuration error: SUPABASE_SERVICE_ROLE_KEY in Vercel is invalid or not a service_role key.",
        },
        { status: 500 }
      );
    }
    if (!membership.isMember) {
      return NextResponse.json(
        {
          error: `Only organization owners or admins can initiate billing (your role: ${membership.role ?? "none"}).`,
        },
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

    const { sellerStateCode, gstRatePercent } = getAppConfig();
    const fallbackPlan = PRICING_PLANS.find((p) => p.slug === plan.slug);
    const effectivePlan = {
      ...plan,
      quarterly_price:
        plan.slug === "starter" ? 1699 : plan.quarterly_price,
      semi_annual_price:
        fallbackPlan?.semi_annual_price ?? Math.round(plan.quarterly_price * 1.88),
      annual_price: plan.slug === "starter" ? 6499 : plan.annual_price,
    };
    const priceSummary = getCyclePriceSummary(effectivePlan, billingCycle);
    const gst = calculateGstPaise(
      priceSummary.totalPrice,
      Number(plan.gst_rate_percent ?? gstRatePercent),
      sellerStateCode,
      org.state_code || sellerStateCode
    );

    const receipt = `qb_${organizationId.slice(0, 8)}_${Date.now()}`;
    const order = await createRazorpayOrder({
      receipt,
      amountPaise: gst.totalPaise,
      currency: plan.currency || "INR",
      notes: {
        organization_id: organizationId,
        plan_slug: plan.slug,
        billing_cycle: billingCycle,
      },
    });

    const { keyId } = getRazorpayCredentials();

    const { data: paymentRow, error: payErr } = await admin
      .from("payments")
      .insert({
        organization_id: organizationId,
        subscription_id: sub?.id ?? null,
        plan_slug: plan.slug,
        billing_cycle: billingCycle,
        provider: "razorpay",
        razorpay_order_id: order.id,
        currency: order.currency || "INR",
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
      action: "billing.razorpay_order_created",
      resourceType: "payment",
      resourceId: paymentRow.id,
      metadata: {
        razorpay_order_id: order.id,
        plan_slug: plan.slug,
        billing_cycle: billingCycle,
        amount_paise: gst.totalPaise,
      },
      ipAddress: ip,
    });

    return NextResponse.json({
      keyId,
      orderId: order.id,
      amountPaise: gst.totalPaise,
      currency: order.currency || "INR",
      planName: plan.name,
      organizationName: org.name,
      customerName: profile?.full_name || org.name,
      customerEmail: org.billing_email || user.email || "",
      customerPhone: profile?.phone || org.phone || "",
      gst,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Order creation failed" },
      { status: 500 }
    );
  }
}
