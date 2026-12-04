import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addBillingCycleDuration,
  computeCashfreeWebhookSignature,
  verifyCashfreeWebhookSignature,
} from "../src/lib/cashfree.ts";

describe("Cashfree PG webhook signature verification & billing cycles", () => {
  const secretKey = "cfsk_ma_test_secret_1234567890";

  it("verifies valid Base64 HMAC-SHA256 webhook signature over timestamp + rawBody", () => {
    const nowMs = 1_796_321_000_000;
    const timestamp = String(nowMs);
    const rawBody = JSON.stringify({
      type: "PAYMENT_SUCCESS_WEBHOOK",
      data: {
        order: { order_id: "qb_org12345_1796321000" },
        payment: { cf_payment_id: 987654321, payment_status: "SUCCESS" },
      },
    });

    const sig = computeCashfreeWebhookSignature(timestamp, rawBody, secretKey);

    assert.equal(
      verifyCashfreeWebhookSignature({
        timestamp,
        signature: sig,
        rawBody,
        secretKey,
        nowMs: nowMs + 15_000,
      }),
      true
    );
  });

  it("rejects tampered payloads, invalid signatures, missing headers, and stale replay timestamps", () => {
    const nowMs = 1_796_321_000_000;
    const timestamp = String(nowMs);
    const rawBody = '{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"order":{"order_id":"qb_1"}}}';
    const sig = computeCashfreeWebhookSignature(timestamp, rawBody, secretKey);

    // Altered body
    assert.equal(
      verifyCashfreeWebhookSignature({
        timestamp,
        signature: sig,
        rawBody: `${rawBody} `,
        secretKey,
        nowMs,
      }),
      false
    );

    // Wrong signature
    assert.equal(
      verifyCashfreeWebhookSignature({
        timestamp,
        signature: "Zm9yZ2VkX3NpZ25hdHVyZQ==",
        rawBody,
        secretKey,
        nowMs,
      }),
      false
    );

    // Missing timestamp header
    assert.equal(
      verifyCashfreeWebhookSignature({
        timestamp: null,
        signature: sig,
        rawBody,
        secretKey,
        nowMs,
      }),
      false
    );

    // Replay attack older than 5-minute window
    assert.equal(
      verifyCashfreeWebhookSignature({
        timestamp,
        signature: sig,
        rawBody,
        secretKey,
        nowMs: nowMs + 10 * 60 * 1000,
      }),
      false
    );
  });

  it("computes monthly, quarterly, and annual billing cycle durations accurately", () => {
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
