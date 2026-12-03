import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addBillingCycleDuration,
  computePaymentSignature,
  computeWebhookSignature,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "../src/lib/razorpay.ts";

describe("Razorpay cryptographic verification", () => {
  const secret = "test_rzp_secret_123456";
  const webhookSecret = "whsec_test_987654";

  it("verifies valid payment signatures and rejects tampered payment IDs", () => {
    const orderId = "order_ABC123";
    const paymentId = "pay_XYZ789";
    const sig = computePaymentSignature(orderId, paymentId, secret);

    assert.equal(verifyPaymentSignature(orderId, paymentId, sig, secret), true);
    assert.equal(
      verifyPaymentSignature(orderId, "pay_TAMPERED", sig, secret),
      false
    );
    assert.equal(
      verifyPaymentSignature(orderId, paymentId, "forged_signature", secret),
      false
    );
  });

  it("verifies valid webhook HMAC-SHA256 signatures and rejects altered payloads", () => {
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_1", order_id: "order_1" } } },
    });
    const sig = computeWebhookSignature(body, webhookSecret);

    assert.equal(verifyWebhookSignature(body, sig, webhookSecret), true);
    assert.equal(
      verifyWebhookSignature(`${body} `, sig, webhookSecret),
      false
    );
    assert.equal(verifyWebhookSignature(body, null, webhookSecret), false);
  });

  it("computes monthly, quarterly, and annual billing cycle renewals", () => {
    const start = new Date("2026-01-15T00:00:00Z");
    assert.equal(
      addBillingCycleDuration(start, "monthly").toISOString(),
      "2026-02-15T00:00:00.000Z"
    );
    assert.equal(
      addBillingCycleDuration(start, "quarterly").toISOString(),
      "2026-04-15T00:00:00.000Z"
    );
    assert.equal(
      addBillingCycleDuration(start, "annual").toISOString(),
      "2027-01-15T00:00:00.000Z"
    );
  });
});
