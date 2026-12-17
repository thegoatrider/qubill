import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateTrialCountdown,
  formatCurrency,
  getCyclePriceSummary,
} from "../src/lib/pricing.ts";

describe("Pricing cycle calculations", () => {
  const samplePlan = {
    monthly_price: 566,
    quarterly_price: 1699,
    semi_annual_price: 3199,
    annual_price: 6499,
  };

  it("computes quarterly cycle accurately with 0% savings", () => {
    const result = getCyclePriceSummary(samplePlan, "quarterly");
    assert.equal(result.totalPrice, 1699);
    assert.equal(result.effectiveMonthlyPrice, 566);
    assert.equal(result.months, 3);
    assert.equal(result.savingsPercent, 0);
  });

  it("computes 6-month (semi_annual) effective monthly price and savings percentage", () => {
    const result = getCyclePriceSummary(samplePlan, "semi_annual");
    assert.equal(result.totalPrice, 3199);
    assert.equal(result.effectiveMonthlyPrice, 533);
    assert.equal(result.months, 6);
    assert.equal(result.savingsPercent, 6);
  });

  it("computes annual effective monthly price and savings percentage", () => {
    const result = getCyclePriceSummary(samplePlan, "annual");
    assert.equal(result.totalPrice, 6499);
    assert.equal(result.effectiveMonthlyPrice, 542);
    assert.equal(result.months, 12);
    assert.equal(result.savingsPercent, 4);
  });

  it("formats INR currency cleanly", () => {
    assert.equal(formatCurrency(9588, "INR"), "₹9,588");
  });
});

describe("Trial countdown calculations", () => {
  it("reports 60 days left immediately after a 60-day trial starts", () => {
    const start = new Date("2026-12-03T12:00:00Z");
    const end = new Date(start.getTime() + 60 * 24 * 60 * 60 * 1000);
    const now = new Date(start.getTime() + 5 * 60 * 1000);

    const countdown = calculateTrialCountdown(
      start.toISOString(),
      end.toISOString(),
      "active",
      now
    );

    assert.equal(countdown.daysLeft, 60);
    assert.equal(countdown.totalDays, 60);
    assert.equal(countdown.progressPercent, 100);
    assert.equal(countdown.isExpired, false);
    assert.equal(countdown.displayStatus, "Active Trial");
  });

  it("marks trial expired when trial_ends_at is in the past", () => {
    const start = new Date("2026-09-01T00:00:00Z");
    const end = new Date("2026-10-31T00:00:00Z");
    const now = new Date("2026-11-02T00:00:00Z");

    const countdown = calculateTrialCountdown(
      start.toISOString(),
      end.toISOString(),
      "active",
      now
    );

    assert.equal(countdown.daysLeft, 0);
    assert.equal(countdown.isExpired, true);
    assert.equal(countdown.displayStatus, "Expired");
  });
});
