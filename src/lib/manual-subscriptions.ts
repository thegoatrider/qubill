export type ManualSubscriptionStatus = "none" | "trial" | "active" | "expired";

export type ManualPaymentMethod = "UPI" | "cash" | "bank" | "other";

export type ManualDurationPreset =
  | "1m"
  | "3m"
  | "12m"
  | "2m_trial"
  | "custom";

export type SubscriptionHealthBadge =
  | "active"
  | "expiring_soon"
  | "expired"
  | "none";

export interface ManualSubscriptionRecord {
  id: string;
  user_id: string;
  plan_name: string;
  status: ManualSubscriptionStatus;
  starts_at: string;
  expires_at: string;
  amount_paid: number;
  payment_method: ManualPaymentMethod;
  note: string;
  activated_by: string | null;
  created_at: string;
  updated_at?: string;
}

export interface ComputedSubscriptionState {
  status: ManualSubscriptionStatus;
  badge: SubscriptionHealthBadge;
  daysRemaining: number | null;
  isExpiringSoon: boolean;
}

const DAY_MS = 86_400_000;
const EXPIRING_SOON_DAYS = 7;

export const MANUAL_DURATION_LABELS: Record<ManualDurationPreset, string> = {
  "1m": "1 month",
  "3m": "3 months",
  "12m": "12 months",
  "2m_trial": "2-month trial",
  custom: "Custom days",
};

export const MANUAL_PAYMENT_METHODS: ManualPaymentMethod[] = [
  "UPI",
  "cash",
  "bank",
  "other",
];

/**
 * Computes the effective subscription status from `expires_at` at read time.
 * A user with no record has status `"none"`.
 */
export function computeManualSubscriptionStatus(
  record: Pick<ManualSubscriptionRecord, "status" | "expires_at"> | null | undefined,
  now: Date = new Date()
): ManualSubscriptionStatus {
  if (!record || record.status === "none") {
    return "none";
  }

  const expiresMs = new Date(record.expires_at).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= now.getTime()) {
    return "expired";
  }

  return record.status === "trial" ? "trial" : "active";
}

/**
 * Computes status, colour-coded badge state (active / expiring in 7 days / expired / none),
 * and remaining days at read time.
 */
export function computeSubscriptionState(
  record: Pick<ManualSubscriptionRecord, "status" | "expires_at"> | null | undefined,
  now: Date = new Date()
): ComputedSubscriptionState {
  const status = computeManualSubscriptionStatus(record, now);

  if (status === "none" || !record) {
    return {
      status: "none",
      badge: "none",
      daysRemaining: null,
      isExpiringSoon: false,
    };
  }

  const expiresMs = new Date(record.expires_at).getTime();
  const remainingMs = expiresMs - now.getTime();

  if (status === "expired" || remainingMs <= 0) {
    return {
      status: "expired",
      badge: "expired",
      daysRemaining: 0,
      isExpiringSoon: false,
    };
  }

  const daysRemaining = Math.ceil(remainingMs / DAY_MS);
  const isExpiringSoon = remainingMs <= EXPIRING_SOON_DAYS * DAY_MS;

  return {
    status,
    badge: isExpiringSoon ? "expiring_soon" : "active",
    daysRemaining,
    isExpiringSoon,
  };
}

function addDurationToDate(
  base: Date,
  preset: ManualDurationPreset,
  customDays?: number
): Date {
  const next = new Date(base.getTime());
  switch (preset) {
    case "1m":
      next.setUTCMonth(next.getUTCMonth() + 1);
      return next;
    case "3m":
      next.setUTCMonth(next.getUTCMonth() + 3);
      return next;
    case "12m":
      next.setUTCMonth(next.getUTCMonth() + 12);
      return next;
    case "2m_trial":
      next.setUTCMonth(next.getUTCMonth() + 2);
      return next;
    case "custom": {
      const days = Math.max(1, Math.min(3650, Math.round(customDays ?? 0)));
      return new Date(base.getTime() + days * DAY_MS);
    }
  }
}

/**
 * Computes new `starts_at`, `expires_at`, and `status` when activating or extending.
 * If the user is still active (or in an active trial), extending adds to their current `expires_at`;
 * otherwise it starts from `now`.
 */
export function calculateActivationDates(params: {
  existing: Pick<ManualSubscriptionRecord, "status" | "starts_at" | "expires_at"> | null | undefined;
  durationPreset: ManualDurationPreset;
  customDays?: number;
  now?: Date;
}): {
  startsAt: string;
  expiresAt: string;
  status: "trial" | "active";
  extendedFromExisting: boolean;
} {
  const now = params.now ?? new Date();
  const currentStatus = computeManualSubscriptionStatus(params.existing, now);
  const isStillActive =
    (currentStatus === "active" || currentStatus === "trial") &&
    Boolean(params.existing?.expires_at);

  const baseDate =
    isStillActive && params.existing
      ? new Date(params.existing.expires_at)
      : now;

  const startsAt =
    isStillActive && params.existing?.starts_at
      ? params.existing.starts_at
      : now.toISOString();

  const expiresAt = addDurationToDate(
    baseDate,
    params.durationPreset,
    params.customDays
  ).toISOString();

  const status: "trial" | "active" =
    params.durationPreset === "2m_trial" ? "trial" : "active";

  return {
    startsAt,
    expiresAt,
    status,
    extendedFromExisting: isStillActive,
  };
}

export const SUBSCRIPTION_ALLOWED_ORIGINS = [
  "https://localhost",
  "capacitor://localhost",
];

export function resolveSubscriptionCorsOrigin(
  requestOrigin: string | null | undefined,
  extraAllowedOrigins: string[] = []
): string {
  const normalized = requestOrigin?.trim().replace(/\/$/, "") ?? "";
  const allowed = new Set([
    ...SUBSCRIPTION_ALLOWED_ORIGINS,
    ...extraAllowedOrigins,
  ]);
  return allowed.has(normalized) ? normalized : "https://localhost";
}
