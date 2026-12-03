import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeNextPath } from "../src/lib/config.ts";
import {
  buildTrialReminderDedupeKey,
  determineTrialReminderMilestone,
} from "../src/lib/email.ts";
import {
  checkRateLimit,
  resetRateLimitStore,
} from "../src/lib/rate-limit.ts";

describe("Security utilities, rate limiting, and trial reminder schedule", () => {
  it("blocks open-redirect paths and defaults safely to /dashboard", () => {
    assert.equal(sanitizeNextPath("/dashboard/outlets"), "/dashboard/outlets");
    assert.equal(sanitizeNextPath("//evil.example.com"), "/dashboard");
    assert.equal(sanitizeNextPath("https://evil.example.com"), "/dashboard");
    assert.equal(sanitizeNextPath(undefined), "/dashboard");
  });

  it("enforces sliding-window rate limits and resets cleanly after window", () => {
    resetRateLimitStore();
    const t0 = 1_700_000_000_000;
    assert.equal(checkRateLimit("ip:1", 2, 1000, t0).allowed, true);
    assert.equal(checkRateLimit("ip:1", 2, 1000, t0 + 100).allowed, true);
    assert.equal(checkRateLimit("ip:1", 2, 1000, t0 + 200).allowed, false);
    assert.equal(checkRateLimit("ip:1", 2, 1000, t0 + 1001).allowed, true);
  });

  it("matches Day 1, Day 30, Day 50, Day 58, and Expiry reminder schedule with unique dedupe keys", () => {
    const start = new Date("2026-12-01T00:00:00Z");
    const end = new Date(start.getTime() + 60 * 86400000);

    assert.equal(
      determineTrialReminderMilestone(
        start.toISOString(),
        end.toISOString(),
        new Date(start.getTime() + 2 * 3600000)
      ),
      null
    );
    assert.equal(
      determineTrialReminderMilestone(
        start.toISOString(),
        end.toISOString(),
        new Date(start.getTime() + 1 * 86400000)
      ),
      "day_1"
    );
    assert.equal(
      determineTrialReminderMilestone(
        start.toISOString(),
        end.toISOString(),
        new Date(start.getTime() + 30 * 86400000)
      ),
      "day_30"
    );
    assert.equal(
      determineTrialReminderMilestone(
        start.toISOString(),
        end.toISOString(),
        new Date(start.getTime() + 50 * 86400000)
      ),
      "day_50"
    );
    assert.equal(
      determineTrialReminderMilestone(
        start.toISOString(),
        end.toISOString(),
        new Date(start.getTime() + 58 * 86400000)
      ),
      "day_58"
    );
    assert.equal(
      determineTrialReminderMilestone(
        start.toISOString(),
        end.toISOString(),
        new Date(start.getTime() + 61 * 86400000)
      ),
      "expired"
    );

    assert.equal(
      buildTrialReminderDedupeKey("org-123", "day_50"),
      "trial_reminder:org-123:day_50"
    );
  });
});
