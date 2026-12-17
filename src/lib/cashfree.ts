import crypto from "node:crypto";

export interface CashfreeOrderInput {
  orderId: string;
  amountPaise: number;
  currency?: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  returnUrl: string;
  notifyUrl?: string;
  orderNote?: string;
  orderTags?: Record<string, string>;
}

export interface CashfreeOrderResponse {
  cf_order_id: string;
  order_id: string;
  order_status: string;
  order_amount: number;
  order_currency: string;
  payment_session_id: string;
}

export interface CashfreePaymentItem {
  cf_payment_id: string | number;
  order_id: string;
  payment_status: string;
  payment_amount: number;
  payment_currency: string;
  payment_message?: string;
  payment_time?: string;
}

export function getCashfreeBaseUrl(): string {
  const env = (
    process.env.CASHFREE_ENV ??
    process.env.NEXT_PUBLIC_CASHFREE_ENV ??
    "sandbox"
  )
    .trim()
    .toLowerCase();
  return env === "production" || env === "prod"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";
}

export function getCashfreeApiVersion(): string {
  return process.env.CASHFREE_API_VERSION?.trim() || "2025-01-01";
}

function getCashfreeHeaders(): Record<string, string> {
  const clientId = process.env.CASHFREE_CLIENT_ID?.trim();
  const clientSecret = process.env.CASHFREE_CLIENT_SECRET?.trim();

  if (
    !clientId ||
    !clientSecret ||
    clientId.includes("CF_SANDBOX_CLIENT_ID") ||
    clientSecret.includes("CF_SANDBOX_CLIENT_SECRET") ||
    clientId.includes("REPLACE_ME") ||
    clientSecret.includes("REPLACE_ME")
  ) {
    throw new Error(
      "Cashfree credentials (CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET) are not configured."
    );
  }

  return {
    "x-client-id": clientId,
    "x-client-secret": clientSecret,
    "x-api-version": getCashfreeApiVersion(),
    "Content-Type": "application/json",
  };
}

/**
 * Computes Cashfree PG webhook signature:
 * Base64(HMAC-SHA256(x-webhook-timestamp + rawBody, clientSecret))
 */
export function computeCashfreeWebhookSignature(
  timestamp: string,
  rawBody: string,
  secretKey: string
): string {
  return crypto
    .createHmac("sha256", secretKey)
    .update(`${timestamp}${rawBody}`, "utf8")
    .digest("base64");
}

/**
 * Verifies Cashfree webhook signature using constant-time comparison and
 * optional timestamp freshness check (default max age: 5 minutes).
 */
export function verifyCashfreeWebhookSignature(params: {
  timestamp: string | null;
  signature: string | null;
  rawBody: string;
  secretKey: string;
  maxAgeMs?: number;
  nowMs?: number;
}): boolean {
  const {
    timestamp,
    signature,
    rawBody,
    secretKey,
    maxAgeMs = 5 * 60 * 1000,
    nowMs = Date.now(),
  } = params;

  if (!timestamp || !signature || !rawBody || !secretKey) {
    return false;
  }

  // Optional replay-attack check when timestamp is numeric epoch (ms or sec)
  const numericTs = Number(timestamp);
  if (Number.isFinite(numericTs) && numericTs > 0 && maxAgeMs > 0) {
    const tsMs = numericTs < 1e12 ? numericTs * 1000 : numericTs;
    if (Math.abs(nowMs - tsMs) > maxAgeMs) {
      return false;
    }
  }

  const expected = computeCashfreeWebhookSignature(timestamp, rawBody, secretKey);
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature.trim(), "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function createCashfreeOrder(
  input: CashfreeOrderInput
): Promise<CashfreeOrderResponse> {
  const headers = getCashfreeHeaders();
  const baseUrl = getCashfreeBaseUrl();
  const sanitizedPhone = input.customerPhone.replace(/\D/g, "").slice(-10) || "9999999999";
  const amountMajor = Number((input.amountPaise / 100).toFixed(2));

  const response = await fetch(`${baseUrl}/orders`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      order_id: input.orderId,
      order_amount: amountMajor,
      order_currency: input.currency || "INR",
      customer_details: {
        customer_id: input.customerId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 45),
        customer_name: input.customerName.slice(0, 100),
        customer_email: input.customerEmail,
        customer_phone: sanitizedPhone,
      },
      order_meta: {
        return_url: input.returnUrl,
        ...(input.notifyUrl ? { notify_url: input.notifyUrl } : {}),
      },
      order_note: input.orderNote || "Qubill subscription",
      ...(input.orderTags ? { order_tags: input.orderTags } : {}),
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Cashfree order creation failed (${response.status}): ${errText}`);
  }

  return (await response.json()) as CashfreeOrderResponse;
}

export async function fetchCashfreeOrder(
  orderId: string
): Promise<CashfreeOrderResponse> {
  const headers = getCashfreeHeaders();
  const baseUrl = getCashfreeBaseUrl();

  const response = await fetch(
    `${baseUrl}/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers,
      cache: "no-store",
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Cashfree order fetch failed (${response.status}): ${errText}`);
  }

  return (await response.json()) as CashfreeOrderResponse;
}

export async function fetchCashfreeOrderPayments(
  orderId: string
): Promise<CashfreePaymentItem[]> {
  const headers = getCashfreeHeaders();
  const baseUrl = getCashfreeBaseUrl();

  const response = await fetch(
    `${baseUrl}/orders/${encodeURIComponent(orderId)}/payments`,
    {
      method: "GET",
      headers,
      cache: "no-store",
    }
  );

  if (!response.ok) {
    return [];
  }

  const data = await response.json();
  return Array.isArray(data) ? (data as CashfreePaymentItem[]) : [];
}

export function addBillingCycleDuration(
  startDate: Date,
  cycle: "monthly" | "quarterly" | "semi_annual" | "annual"
): Date {
  const next = new Date(startDate.getTime());
  if (cycle === "monthly") {
    next.setUTCMonth(next.getUTCMonth() + 1);
  } else if (cycle === "quarterly") {
    next.setUTCMonth(next.getUTCMonth() + 3);
  } else if (cycle === "semi_annual") {
    next.setUTCMonth(next.getUTCMonth() + 6);
  } else {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  }
  return next;
}
