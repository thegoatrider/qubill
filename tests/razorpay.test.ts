import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import { hasActiveSoftwareAccess } from "../src/lib/licensing.ts";
import {
  addBillingCycleDuration,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../src/lib/razorpay.ts";

describe("Razorpay payment/webhook verification & 45-day payment wall", () => {
  const secret = "rzp_test_secret_12345";

  it("verifies valid Razorpay Checkout HMAC-SHA256 payment signature", () => {
    const orderId = "order_Qubill123";
    const paymentId = "pay_Qubill456";
    const sig = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`, "utf8")
      .digest("hex");

    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: sig,
        secretKey: secret,
      }),
      true
    );

    assert.equal(
      verifyRazorpayPaymentSignature({
        orderId,
        paymentId,
        signature: "deadbeef".repeat(8),
        secretKey: secret,
      }),
      false
    );
  });

  it("verifies Razorpay webhook signature over raw body", () => {
    const rawBody = JSON.stringify({ event: "payment.captured" });
    const sig = crypto
      .createHmac("sha256", secret)
      .update(rawBody, "utf8")
      .digest("hex");

    assert.equal(
      verifyRazorpayWebhookSignature({
        signature: sig,
        rawBody,
        secretKey: secret,
      }),
      true
    );

    assert.equal(
      verifyRazorpayWebhookSignature({
        signature: sig,
        rawBody: '{"event":"payment.failed"}',
        secretKey: secret,
      }),
      false
    );
  });

  it("enforces hard payment wall after 45-day free trial expires", () => {
    const now = new Date("2026-12-05T12:00:00Z");
    const futureTrial = "2027-01-19T12:00:00Z"; // +45 days
    const pastTrial = "2026-12-04T12:00:00Z"; // expired

    const unclaimed = hasActiveSoftwareAccess(
      {
        orgStatus: "active",
        subscriptionStatus: "trialing",
        trialClaimed: false,
        trialEndsAt: futureTrial,
        licenseStatus: "active",
      },
      now
    );
    assert.equal(unclaimed.allowed, false);
    assert.equal(unclaimed.reason, "trial_not_claimed");

    assert.equal(
      hasActiveSoftwareAccess(
        {
          orgStatus: "active",
          subscriptionStatus: "trialing",
          trialClaimed: true,
          trialEndsAt: futureTrial,
          licenseStatus: "active",
        },
        now
      ).allowed,
      true
    );

    const expired = hasActiveSoftwareAccess(
      {
        orgStatus: "active",
        subscriptionStatus: "trialing",
        trialEndsAt: pastTrial,
        licenseStatus: "active",
      },
      now
    );
    assert.equal(expired.allowed, false);
    assert.equal(expired.reason, "payment_required");

    // Paid active subscription unlocks software
    assert.equal(
      hasActiveSoftwareAccess(
        {
          orgStatus: "active",
          subscriptionStatus: "active",
          currentPeriodEnd: futureTrial,
          licenseStatus: "active",
        },
        now
      ).allowed,
      true
    );

    // Platform admin Demo Engine always allowed
    assert.equal(
      hasActiveSoftwareAccess(
        {
          isPlatformAdmin: true,
          orgStatus: "active",
          subscriptionStatus: "expired",
        },
        now
      ).allowed,
      true
    );
  });

  it("computes billing cycle durations accurately", () => {
    const start = new Date("2026-12-05T00:00:00Z");
    assert.equal(
      addBillingCycleDuration(start, "monthly").toISOString(),
      "2027-01-05T00:00:00.000Z"
    );
    assert.equal(
      addBillingCycleDuration(start, "quarterly").toISOString(),
      "2027-03-05T00:00:00.000Z"
    );
    assert.equal(
      addBillingCycleDuration(start, "annual").toISOString(),
      "2027-12-05T00:00:00.000Z"
    );
  });
});
