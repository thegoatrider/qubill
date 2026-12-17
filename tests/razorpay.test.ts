import assert from "node:assert/strict";
import crypto from "node:crypto";
import { describe, it } from "node:test";
import {
  computeLiveSubscriptionStatus,
  hasActiveSoftwareAccess,
} from "../src/lib/licensing.ts";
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

  it("enforces Razorpay-only access and immediate expiry without trial bypass", () => {
    const now = new Date("2026-12-05T12:00:00Z");
    const futurePeriod = "2027-01-05T12:00:00Z";
    const pastPeriod = "2026-12-04T12:00:00Z";

    // Trialing accounts are NOT allowed without Razorpay payment
    const trialing = hasActiveSoftwareAccess(
      {
        orgStatus: "active",
        subscriptionStatus: "trialing",
        trialClaimed: true,
        trialEndsAt: futurePeriod,
        licenseStatus: "active",
      },
      now
    );
    assert.equal(trialing.allowed, false);
    assert.equal(trialing.reason, "payment_required");

    // Expired paid subscription immediately stops working
    const expiredPaid = hasActiveSoftwareAccess(
      {
        orgStatus: "active",
        subscriptionStatus: "active",
        currentPeriodEnd: pastPeriod,
        licenseStatus: "active",
      },
      now
    );
    assert.equal(expiredPaid.allowed, false);
    assert.equal(expiredPaid.reason, "expired");
    assert.equal(
      computeLiveSubscriptionStatus(
        { status: "active", current_period_end: pastPeriod },
        now
      ),
      "expired"
    );

    // Paid active subscription unlocks software until period end
    assert.equal(
      hasActiveSoftwareAccess(
        {
          orgStatus: "active",
          subscriptionStatus: "active",
          currentPeriodEnd: futurePeriod,
          licenseStatus: "active",
        },
        now
      ).allowed,
      true
    );
    assert.equal(
      computeLiveSubscriptionStatus(
        { status: "active", current_period_end: futurePeriod },
        now
      ),
      "active"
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
      addBillingCycleDuration(start, "quarterly").toISOString(),
      "2027-03-05T00:00:00.000Z"
    );
    assert.equal(
      addBillingCycleDuration(start, "semi_annual").toISOString(),
      "2027-06-05T00:00:00.000Z"
    );
    assert.equal(
      addBillingCycleDuration(start, "annual").toISOString(),
      "2027-12-05T00:00:00.000Z"
    );
  });
});
