"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Check, CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import { formatCurrency, getCyclePriceSummary } from "@/lib/pricing";
import type { BillingCycle, Plan } from "@/lib/types";

export interface ActiveSubscriptionSummary {
  planName: string;
  billingCycle: BillingCycle;
  expiresAt: string | null;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>;
  modal?: {
    ondismiss?: () => void;
  };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
    };
  }
}

interface PricingPageClientProps {
  plans: Plan[];
  isLoggedIn?: boolean;
  organizationId?: string | null;
  paymentsAvailable?: boolean;
  activeSubscription?: ActiveSubscriptionSummary | null;
  expiredAt?: string | null;
}

const CYCLES: { id: BillingCycle; label: string; badge?: string }[] = [
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly", badge: "Save 10%" },
  { id: "annual", label: "Annual", badge: "Save 20%" },
];

const CYCLE_LABELS: Record<BillingCycle, string> = {
  monthly: "Monthly",
  quarterly: "Quarterly",
  annual: "Annual",
};

function formatDate(isoDate: string | null): string {
  if (!isoDate) return "Active";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return "Active";
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PricingPageClient({
  plans,
  isLoggedIn = false,
  organizationId = null,
  paymentsAvailable = false,
  activeSubscription,
  expiredAt = null,
}: PricingPageClientProps) {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>("annual");
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRazorpayCheckout(planSlug: string) {
    if (!organizationId) {
      router.push(
        `/dashboard/subscription?plan=${encodeURIComponent(planSlug)}&cycle=${encodeURIComponent(cycle)}`
      );
      return;
    }

    setError(null);
    setLoadingPlan(planSlug);

    try {
      const orderRes = await fetch("/api/billing/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          planSlug,
          billingCycle: cycle,
        }),
      });
      const orderData = await orderRes.json();

      if (!orderRes.ok) {
        setError(
          orderData.error ||
            "Unable to start Razorpay checkout right now. Please try again."
        );
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setError(
          "Unable to load Razorpay checkout. Please check your connection and try again."
        );
        return;
      }

      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || "INR",
        name: "Qubill",
        description: `${orderData.planName} (${cycle}) — ${orderData.organizationName}`,
        order_id: orderData.orderId,
        prefill: {
          name: orderData.customerName || "",
          email: orderData.customerEmail || "",
          contact: orderData.customerPhone || "",
        },
        theme: { color: "#059669" },
        handler: async (response) => {
          setVerifying(true);
          try {
            const verifyRes = await fetch("/api/billing/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                organizationId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) {
              setError(
                verifyData.error ||
                  "Could not confirm your payment. Please contact support."
              );
              return;
            }
            router.push("/dashboard");
            router.refresh();
          } catch (err) {
            setError(
              err instanceof Error ? err.message : "Could not verify payment."
            );
          } finally {
            setVerifying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoadingPlan(null);
          },
        },
      });

      razorpay.open();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unexpected checkout error."
      );
    } finally {
      setLoadingPlan(null);
    }
  }

  if (activeSubscription) {
    return (
      <section className="border-t border-slate-200/80 bg-slate-50/70 py-14 sm:py-20">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <div className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Active Subscription</span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {activeSubscription.planName} Plan
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Your account currently has an active{" "}
              {CYCLE_LABELS[activeSubscription.billingCycle].toLowerCase()}{" "}
              subscription.
            </p>

            <div className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Current Plan
                </p>
                <p className="mt-1 text-base font-semibold text-slate-900">
                  {activeSubscription.planName} (
                  {CYCLE_LABELS[activeSubscription.billingCycle]})
                </p>
              </div>
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
                  Expiry Date
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-base font-semibold text-slate-900">
                  <Calendar
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                  <span>{formatDate(activeSubscription.expiresAt)}</span>
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/dashboard/subscription"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                <span>Manage / Upgrade Plan</span>
              </Link>

              <Link
                href="/dashboard"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Go to Dashboard
              </Link>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="pricing"
      className="scroll-mt-20 border-t border-slate-200/80 bg-slate-50/70 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {expiredAt ? (
          <div className="mx-auto mb-8 max-w-3xl rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-center">
            <p className="text-sm font-bold text-red-900">
              Your subscription has expired ({formatDate(expiredAt)})
            </p>
            <p className="mt-1 text-xs text-red-800">
              Select a plan and duration below to recharge via Razorpay and
              restore access immediately.
            </p>
          </div>
        ) : null}

        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
            Simple, transparent pricing
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Plans built for every restaurant size
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Select your plan and billing duration. Your account activates
            instantly upon Razorpay payment confirmation.
          </p>

          <div
            role="radiogroup"
            aria-label="Billing cycle"
            className="mt-8 inline-flex w-full max-w-md items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
          >
            {CYCLES.map((item) => {
              const active = cycle === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setCycle(item.id)}
                  className={`flex flex-1 flex-col items-center justify-center rounded-lg px-2 py-2 text-xs font-semibold transition sm:flex-row sm:gap-1.5 sm:text-sm ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                        active
                          ? "bg-emerald-500/20 text-emerald-200"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {verifying ? (
          <div className="mx-auto mt-6 flex max-w-xl items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Confirming your payment and activating your account...</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mx-auto mt-6 max-w-xl rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const summary = getCyclePriceSummary(plan, cycle);
            const monthlyFormatted = formatCurrency(
              summary.effectiveMonthlyPrice,
              plan.currency
            );
            const totalFormatted = formatCurrency(
              summary.totalPrice,
              plan.currency
            );

            const canPayDirectly =
              isLoggedIn && Boolean(organizationId) && paymentsAvailable;
            const ctaHref = isLoggedIn
              ? `/dashboard/subscription?plan=${encodeURIComponent(plan.slug)}&cycle=${encodeURIComponent(cycle)}`
              : `/signup?plan=${encodeURIComponent(plan.slug)}&cycle=${encodeURIComponent(cycle)}`;

            return (
              <article
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border bg-white p-6 shadow-xs transition ${
                  plan.is_popular
                    ? "border-emerald-600 ring-1 ring-emerald-600"
                    : "border-slate-200"
                }`}
              >
                {plan.is_popular ? (
                  <span className="absolute -top-3 left-6 rounded-full bg-emerald-600 px-3 py-0.5 text-xs font-semibold text-white">
                    Most popular
                  </span>
                ) : null}

                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {plan.name}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{plan.tagline}</p>
                </div>

                <div className="mt-6 border-b border-slate-100 pb-6">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                      {monthlyFormatted}
                    </span>
                    <span className="text-sm text-slate-500">/ month</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {summary.months === 1
                      ? summary.billingNote
                      : `${totalFormatted} ${summary.billingNote.toLowerCase()}${
                          summary.savingsPercent > 0
                            ? ` · Save ${summary.savingsPercent}%`
                            : ""
                        }`}
                  </p>
                </div>

                <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-700">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <Check
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {canPayDirectly ? (
                  <button
                    type="button"
                    disabled={loadingPlan === plan.slug || verifying}
                    onClick={() => handleRazorpayCheckout(plan.slug)}
                    className={`mt-8 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                      plan.is_popular
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    {loadingPlan === plan.slug ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Opening Razorpay...</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {expiredAt
                            ? `Recharge ${plan.name}`
                            : `Pay & Activate ${plan.name}`}
                        </span>
                      </>
                    )}
                  </button>
                ) : (
                  <Link
                    href={ctaHref}
                    className={`mt-8 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                      plan.is_popular
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isLoggedIn
                        ? expiredAt
                          ? `Recharge ${plan.name}`
                          : `Subscribe to ${plan.name}`
                        : `Choose ${plan.name}`}
                    </span>
                  </Link>
                )}
              </article>
            );
          })}
        </div>

        <p className="mt-8 text-center text-sm font-medium text-slate-700">
          Instant activation via Razorpay · Automatic GST tax invoice after
          payment
        </p>

        <p className="mt-2 text-center text-xs text-slate-500">
          All prices shown exclude applicable GST.
        </p>
      </div>
    </section>
  );
}
