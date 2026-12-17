"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { formatCurrency, getCyclePriceSummary } from "@/lib/pricing";
import type { BillingCycle, Plan } from "@/lib/types";

interface PricingSectionProps {
  plans: Plan[];
}

const CYCLES: { id: BillingCycle; label: string; badge?: string }[] = [
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly", badge: "Save 10%" },
  { id: "annual", label: "Annual", badge: "Save 20%" },
];

export function PricingSection({ plans }: PricingSectionProps) {
  const [cycle, setCycle] = useState<BillingCycle>("annual");

  return (
    <section
      id="pricing"
      className="scroll-mt-20 border-t border-slate-200/80 bg-slate-50/70 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
            Simple, transparent pricing
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Plans built for every restaurant size
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Switch between monthly, quarterly, and annual billing cycles to
            compare plans for your outlets.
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

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => {
            const summary = getCyclePriceSummary(plan, cycle);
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
                  <h3 className="text-lg font-bold text-slate-900">
                    {plan.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">{plan.tagline}</p>
                </div>

                <div className="mt-6 border-b border-slate-100 pb-6">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                      {formatCurrency(
                        summary.effectiveMonthlyPrice,
                        plan.currency
                      )}
                    </span>
                    <span className="text-sm text-slate-500">/ month</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {summary.months === 1
                      ? summary.billingNote
                      : `${formatCurrency(summary.totalPrice, plan.currency)} ${summary.billingNote.toLowerCase()}${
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

                <Link
                  href={`/signup?plan=${encodeURIComponent(plan.slug)}&cycle=${encodeURIComponent(cycle)}`}
                  className={`mt-8 inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                    plan.is_popular
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "border border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  Choose {plan.name}
                </Link>
              </article>
            );
          })}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          All prices shown exclude applicable GST. Upgrade, add outlets, or
          switch billing cycles anytime from your Owner Dashboard.
        </p>
      </div>
    </section>
  );
}
