import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateActivationDates,
  computeManualSubscriptionStatus,
  computeSubscriptionState,
  resolveSubscriptionCorsOrigin,
} from "../src/lib/manual-subscriptions.ts";

const NOW = new Date("2026-12-10T10:00:00.000Z");

describe("Manual subscription read-time status, badges, and activation/extension", () => {
  it('returns "none" when a user has no subscription record', () => {
    assert.equal(computeManualSubscriptionStatus(null, NOW), "none");
    assert.deepEqual(computeSubscriptionState(undefined, NOW), {
      status: "none",
      badge: "none",
      daysRemaining: null,
      isExpiringSoon: false,
    });
  });

  it("computes expired status at read time when expires_at is in the past", () => {
    const state = computeSubscriptionState(
      {
        status: "active",
        expires_at: "2026-12-09T10:00:00.000Z",
      },
      NOW
    );
    assert.equal(state.status, "expired");
    assert.equal(state.badge, "expired");
    assert.equal(state.daysRemaining, 0);
    assert.equal(state.isExpiringSoon, false);
  });

  it("marks active subscriptions expiring within 7 days as expiring_soon", () => {
    const state = computeSubscriptionState(
      {
        status: "active",
        expires_at: "2026-12-15T10:00:00.000Z",
      },
      NOW
    );
    assert.equal(state.status, "active");
    assert.equal(state.badge, "expiring_soon");
    assert.equal(state.daysRemaining, 5);
    assert.equal(state.isExpiringSoon, true);
  });

  it("preserves trial status while unexpired and marks >7 days as active badge", () => {
    const state = computeSubscriptionState(
      {
        status: "trial",
        expires_at: "2027-01-10T10:00:00.000Z",
      },
      NOW
    );
    assert.equal(state.status, "trial");
    assert.equal(state.badge, "active");
    assert.equal(state.daysRemaining, 31);
    assert.equal(state.isExpiringSoon, false);
  });

  it("starts from today when user has no record or is expired", () => {
    const fromNone = calculateActivationDates({
      existing: null,
      durationPreset: "2m_trial",
      now: NOW,
    });
    assert.equal(fromNone.extendedFromExisting, false);
    assert.equal(fromNone.status, "trial");
    assert.equal(fromNone.startsAt, NOW.toISOString());
    assert.equal(fromNone.expiresAt, "2027-02-10T10:00:00.000Z");

    const fromExpired = calculateActivationDates({
      existing: {
        status: "active",
        starts_at: "2026-01-01T00:00:00.000Z",
        expires_at: "2026-11-01T00:00:00.000Z",
      },
      durationPreset: "custom",
      customDays: 45,
      now: NOW,
    });
    assert.equal(fromExpired.extendedFromExisting, false);
    assert.equal(fromExpired.status, "active");
    assert.equal(fromExpired.startsAt, NOW.toISOString());
    assert.equal(
      fromExpired.expiresAt,
      new Date(NOW.getTime() + 45 * 86_400_000).toISOString()
    );
  });

  it("extends from current expires_at when user is still active", () => {
    const extended = calculateActivationDates({
      existing: {
        status: "active",
        starts_at: "2026-11-01T10:00:00.000Z",
        expires_at: "2026-12-20T10:00:00.000Z",
      },
      durationPreset: "3m",
      now: NOW,
    });
    assert.equal(extended.extendedFromExisting, true);
    assert.equal(extended.status, "active");
    assert.equal(extended.startsAt, "2026-11-01T10:00:00.000Z");
    assert.equal(extended.expiresAt, "2027-03-20T10:00:00.000Z");
  });

  it("allows CORS for https://localhost and capacitor://localhost", () => {
    assert.equal(
      resolveSubscriptionCorsOrigin("https://localhost"),
      "https://localhost"
    );
    assert.equal(
      resolveSubscriptionCorsOrigin("capacitor://localhost"),
      "capacitor://localhost"
    );
    assert.equal(
      resolveSubscriptionCorsOrigin("https://evil.example.com"),
      "https://localhost"
    );
  });
});
