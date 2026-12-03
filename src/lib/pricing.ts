import type { BillingCycle, Plan } from "./types";

export interface CyclePriceSummary {
  cycle: BillingCycle;
  totalPrice: number;
  effectiveMonthlyPrice: number;
  months: number;
  savingsPercent: number;
  billingNote: string;
}

export function getCyclePriceSummary(
  plan: Pick<Plan, "monthly_price" | "quarterly_price" | "annual_price">,
  cycle: BillingCycle
): CyclePriceSummary {
  if (cycle === "monthly") {
    return {
      cycle,
      totalPrice: plan.monthly_price,
      effectiveMonthlyPrice: plan.monthly_price,
      months: 1,
      savingsPercent: 0,
      billingNote: "Billed monthly",
    };
  }

  if (cycle === "quarterly") {
    const months = 3;
    const baseline = plan.monthly_price * months;
    const savingsPercent =
      baseline > 0
        ? Math.max(0, Math.round(((baseline - plan.quarterly_price) / baseline) * 100))
        : 0;
    return {
      cycle,
      totalPrice: plan.quarterly_price,
      effectiveMonthlyPrice: Math.round(plan.quarterly_price / months),
      months,
      savingsPercent,
      billingNote: "Billed quarterly",
    };
  }

  const months = 12;
  const baseline = plan.monthly_price * months;
  const savingsPercent =
    baseline > 0
      ? Math.max(0, Math.round(((baseline - plan.annual_price) / baseline) * 100))
      : 0;

  return {
    cycle,
    totalPrice: plan.annual_price,
    effectiveMonthlyPrice: Math.round(plan.annual_price / months),
    months,
    savingsPercent,
    billingNote: "Billed annually",
  };
}

export function formatCurrency(amount: number, currency = "INR"): string {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export interface TrialCountdown {
  daysLeft: number;
  totalDays: number;
  progressPercent: number;
  isExpired: boolean;
  displayStatus: "Active Trial" | "Expired" | "Converted";
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function calculateTrialCountdown(
  startedAtIso: string,
  trialEndsAtIso: string,
  status: "active" | "expired" | "converted",
  now: Date = new Date()
): TrialCountdown {
  const startMs = new Date(startedAtIso).getTime();
  const endMs = new Date(trialEndsAtIso).getTime();
  const nowMs = now.getTime();

  const totalDays = Math.max(1, Math.round((endMs - startMs) / MS_PER_DAY));
  const rawRemainingMs = endMs - nowMs;
  const daysLeft = rawRemainingMs > 0 ? Math.ceil(rawRemainingMs / MS_PER_DAY) : 0;
  const isExpired = status === "expired" || (status === "active" && daysLeft === 0);

  const clampedRemaining = Math.min(totalDays, Math.max(0, daysLeft));
  const progressPercent = Math.round((clampedRemaining / totalDays) * 100);

  let displayStatus: TrialCountdown["displayStatus"] = "Active Trial";
  if (status === "converted") {
    displayStatus = "Converted";
  } else if (isExpired) {
    displayStatus = "Expired";
  }

  return {
    daysLeft,
    totalDays,
    progressPercent,
    isExpired,
    displayStatus,
  };
}
