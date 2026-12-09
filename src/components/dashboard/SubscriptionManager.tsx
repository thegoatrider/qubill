"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CreditCard, FileText, Gift, Loader2, Printer } from "lucide-react";
import { formatPaise } from "@/lib/gst";
import {
  computeSubscriptionState,
  type ManualSubscriptionRecord,
} from "@/lib/manual-subscriptions";
import {
  calculateTrialCountdown,
  formatCurrency,
  getCyclePriceSummary,
} from "@/lib/pricing";
import type {
  BillingCycle,
  Invoice,
  Payment,
  Plan,
  Subscription,
} from "@/lib/types";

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

interface SubscriptionManagerProps {
  appName: string;
  organizationId: string;
  subscription: Subscription | null;
  manualSubscription?: ManualSubscriptionRecord | null;
  plans: Plan[];
  payments: Payment[];
  invoices: Invoice[];
  paymentsAvailable: boolean;
  whatsappNumber?: string;
  userEmail?: string;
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

export function SubscriptionManager({
  appName,
  organizationId,
  subscription,
  manualSubscription = null,
  plans,
  payments,
  invoices,
  paymentsAvailable,
  whatsappNumber = "919993234987",
  userEmail = "",
}: SubscriptionManagerProps) {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>(
    subscription?.billing_cycle ?? "annual"
  );
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [claimingTrial, setClaimingTrial] = useState(false);
  const [trialClaimedLocally, setTrialClaimedLocally] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function verifyPaymentServerSide(rzpResponse: RazorpaySuccessResponse) {
    setError(null);
    setVerifying(true);
    try {
      const verifyRes = await fetch("/api/billing/verify-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          razorpayOrderId: rzpResponse.razorpay_order_id,
          razorpayPaymentId: rzpResponse.razorpay_payment_id,
          razorpaySignature: rzpResponse.razorpay_signature,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok) {
        setError(
          verifyData.error || "Could not confirm your payment. Please contact support."
        );
        return;
      }
      setNotice(
        verifyData.alreadyProcessed
          ? "Payment already confirmed and your subscription is active."
          : `Payment confirmed! Tax invoice ${verifyData.invoiceNumber} has been issued and your Qubilling access is active.`
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not verify payment."
      );
    } finally {
      setVerifying(false);
    }
  }

  async function handleCheckout(planSlug: string) {
    setError(null);
    setNotice(null);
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
          orderData.error || "Unable to start checkout right now. Please try again."
        );
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        setError("Unable to load payment checkout. Please check your connection and try again.");
        return;
      }

      const razorpay = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || "INR",
        name: appName,
        description: `${orderData.planName} (${cycle}) — ${orderData.organizationName}`,
        order_id: orderData.orderId,
        prefill: {
          name: orderData.customerName || "",
          email: orderData.customerEmail || "",
          contact: orderData.customerPhone || "",
        },
        theme: {
          color: "#059669",
        },
        handler: async (response) => {
          await verifyPaymentServerSide(response);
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

  async function handleClaimTrial() {
    setError(null);
    setNotice(null);
    setClaimingTrial(true);
    try {
      const res = await fetch("/api/billing/claim-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Could not activate 45-day free trial.");
        return;
      }
      setTrialClaimedLocally(true);
      setNotice(
        "Your 45-day free trial is now active! You can now download and launch Qubilling POS."
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not activate free trial."
      );
    } finally {
      setClaimingTrial(false);
    }
  }

  async function handleCancel() {
    setError(null);
    setNotice(null);
    setCancelling(true);
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not cancel renewal.");
        return;
      }
      setNotice(
        "Auto-renewal cancelled. Your access continues until the end of the current billing period."
      );
      router.refresh();
    } finally {
      setCancelling(false);
    }
  }

  const isTrialUnclaimed =
    !trialClaimedLocally &&
    subscription?.status === "trialing" &&
    subscription?.trial_claimed === false;
  const trialCountdown =
    subscription?.status === "trialing" &&
    subscription.trial_claimed !== false &&
    subscription.trial_started_at &&
    subscription.trial_ends_at
      ? calculateTrialCountdown(
          subscription.trial_started_at,
          subscription.trial_ends_at,
          "active"
        )
      : null;

  const isExpiredOrUnpaid =
    subscription?.status === "expired" ||
    subscription?.status === "cancelled" ||
    Boolean(trialCountdown?.isExpired);

  const manualState = computeSubscriptionState(manualSubscription);
  const hasManualRecord =
    manualSubscription !== null && manualState.status !== "none";
  const isManualActive =
    manualState.status === "active" || manualState.status === "trial";

  return (
    <div className="space-y-6">
      {hasManualRecord && manualSubscription ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {manualSubscription.plan_name}
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    manualState.badge === "expired"
                      ? "bg-red-100 text-red-800"
                      : manualState.badge === "expiring_soon"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {manualState.badge === "expired"
                    ? "Expired"
                    : manualState.badge === "expiring_soon"
                      ? `Expiring in ${manualState.daysRemaining}d (${manualState.status})`
                      : manualState.status === "trial"
                        ? `Trial Active (${manualState.daysRemaining}d left)`
                        : `Active (${manualState.daysRemaining}d left)`}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600">
                Started{" "}
                <strong className="text-slate-900">
                  {new Date(manualSubscription.starts_at).toLocaleDateString(
                    "en-IN"
                  )}
                </strong>{" "}
                · {isManualActive ? "Valid until" : "Expired on"}{" "}
                <strong className="text-slate-900">
                  {new Date(manualSubscription.expires_at).toLocaleDateString(
                    "en-IN"
                  )}
                </strong>
                {manualSubscription.amount_paid > 0
                  ? ` · Paid ₹${Number(manualSubscription.amount_paid).toLocaleString("en-IN")} (${manualSubscription.payment_method})`
                  : ` · ${manualSubscription.payment_method}`}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Active Plan Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Active Plan
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                  isExpiredOrUnpaid
                    ? "bg-red-100 text-red-800"
                    : isTrialUnclaimed
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {isManualActive
                  ? manualState.status === "trial"
                    ? "Trial Active"
                    : "Active"
                  : manualState.status === "expired"
                    ? "Expired — Activation Required"
                    : "Inactive — Activation Required"}
              </span>
            </div>

            {!isManualActive ? (
              <p className="mt-1.5 text-sm text-slate-600">
                Your account does not have an active subscription yet. Contact
                support or complete payment to have your account activated.
              </p>
            ) : null}

            {isTrialUnclaimed ? (
              <p className="mt-1.5 text-sm text-slate-600">
                Choose a paid plan below or click{" "}
                <strong>Claim Your 45-Day Free Trial</strong> at the bottom to
                unlock Qubilling POS.
              </p>
            ) : subscription?.status === "trialing" && trialCountdown ? (
              <div className="mt-2 space-y-2">
                <p className="text-sm text-slate-600">
                  45-Day Free Trial ·{" "}
                  <strong className="text-slate-900">
                    {trialCountdown.daysLeft} of {trialCountdown.totalDays} days
                    left
                  </strong>{" "}
                  · Started{" "}
                  {new Date(subscription.trial_started_at).toLocaleDateString(
                    "en-IN"
                  )}{" "}
                  · Ends{" "}
                  {new Date(subscription.trial_ends_at).toLocaleDateString(
                    "en-IN"
                  )}
                </p>
                <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      trialCountdown.isExpired ? "bg-red-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${trialCountdown.progressPercent}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-600">
                Plan:{" "}
                <strong className="capitalize text-slate-900">
                  {subscription?.plan_slug ?? "growth"}
                </strong>{" "}
                · Cycle:{" "}
                <span className="capitalize">
                  {subscription?.billing_cycle ?? "monthly"}
                </span>
                {subscription?.current_period_end
                  ? ` · Valid until ${new Date(subscription.current_period_end).toLocaleDateString("en-IN")}`
                  : ""}
              </p>
            )}
            {subscription?.cancel_at_period_end ? (
              <p className="mt-1 text-xs font-medium text-amber-700">
                Scheduled to cancel at period end.
              </p>
            ) : null}
          </div>

          {subscription?.status === "active" && !subscription.cancel_at_period_end ? (
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancel}
              className="inline-flex min-h-9 items-center rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              {cancelling ? "Cancelling..." : "Cancel auto-renewal"}
            </button>
          ) : null}
        </div>

        {verifying ? (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Confirming your payment and activating your plan...</span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {notice}
          </div>
        ) : null}
      </section>

      {/* Plan Upgrade Selection */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Choose or Upgrade Your Plan
            </h2>
            <p className="text-xs text-slate-500">
              Instant activation · GST tax invoice issued automatically after
              payment
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
            {(["monthly", "quarterly", "annual"] as BillingCycle[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycle(c)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  cycle === c
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {plans.map((plan) => {
            const summary = getCyclePriceSummary(plan, cycle);
            const isCurrent =
              subscription?.status === "active" &&
              subscription.plan_slug === plan.slug &&
              subscription.billing_cycle === cycle;

            return (
              <div
                key={plan.id}
                className={`flex flex-col rounded-xl border p-5 ${
                  plan.is_popular
                    ? "border-emerald-600 ring-1 ring-emerald-600"
                    : "border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">{plan.name}</h3>
                  {plan.is_popular ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Popular
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-slate-500">{plan.tagline}</p>

                <div className="mt-4">
                  <span className="text-2xl font-bold text-slate-900">
                    {formatCurrency(summary.effectiveMonthlyPrice, plan.currency)}
                  </span>
                  <span className="text-xs text-slate-500"> / mo</span>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatCurrency(summary.totalPrice, plan.currency)}{" "}
                    {summary.billingNote.toLowerCase()} +{" "}
                    {plan.gst_rate_percent ?? 18}% GST
                  </p>
                </div>

                <ul className="mt-4 flex-1 space-y-2 text-xs text-slate-600">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {paymentsAvailable ? (
                  <button
                    type="button"
                    disabled={loadingPlan === plan.slug || isCurrent}
                    onClick={() => handleCheckout(plan.slug)}
                    className={`mt-5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition disabled:opacity-50 ${
                      plan.is_popular
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {loadingPlan === plan.slug ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Opening Checkout...</span>
                      </>
                    ) : isCurrent ? (
                      <span>Current plan</span>
                    ) : (
                      <>
                        <CreditCard className="h-3.5 w-3.5" />
                        <span>Subscribe &amp; Pay</span>
                      </>
                    )}
                  </button>
                ) : (
                  <a
                    href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
                      `Hi! I would like to pay & activate the ${plan.name} (${cycle}) plan for ${userEmail || "my Qubill account"}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`mt-5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition ${
                      plan.is_popular
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    Pay via WhatsApp
                  </a>
                )}
              </div>
            );
          })}
        </div>

        {isTrialUnclaimed ? (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Gift className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Want to try Qubill before paying?
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Claim 45 days of full access to Qubilling POS for free.
                    Payment is required only after your 45-day trial ends.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={claimingTrial}
                onClick={handleClaimTrial}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {claimingTrial ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Activating 45-Day Trial...</span>
                  </>
                ) : (
                  <>
                    <Gift className="h-4 w-4" aria-hidden="true" />
                    <span>Claim Your 45-Day Free Trial</span>
                  </>
                )}
              </button>
            </div>
            {error ? (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {error}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Payment History & GST Invoices */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900">Payment History</h2>
          {payments.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No payments recorded yet. Choose a plan above to activate paid
              billing.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Plan</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {new Date(p.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-3 capitalize text-slate-700">
                        {p.plan_slug ?? "—"} ({p.billing_cycle ?? "—"})
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        {formatPaise(p.amount_paise, p.currency)}
                      </td>
                      <td className="py-2.5 capitalize">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            p.status === "captured"
                              ? "bg-emerald-50 text-emerald-700"
                              : p.status === "failed"
                                ? "bg-red-50 text-red-700"
                                : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">GST Invoices</h2>
          </div>
          {invoices.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              GST tax invoices are generated automatically after each payment.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 text-xs">
              {invoices.map((inv) => (
                <li
                  key={inv.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-mono font-semibold text-slate-900">
                      {inv.invoice_number}
                    </p>
                    <p className="text-slate-500">
                      {new Date(inv.issued_at).toLocaleDateString("en-IN")} ·
                      GST {inv.gst_rate_percent}% ({formatPaise(inv.tax_paise, inv.currency)})
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-right">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {formatPaise(inv.total_paise, inv.currency)}
                      </p>
                      <span className="capitalize text-emerald-700">
                        {inv.status}
                      </span>
                    </div>
                    <Link
                      href={`/dashboard/invoices/${inv.id}`}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3 w-3" />
                      <span>PDF</span>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
