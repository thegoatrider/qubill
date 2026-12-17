import crypto from "node:crypto";

export interface RazorpayOrderInput {
  receipt: string;
  amountPaise: number;
  currency?: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  entity: string;
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  created_at: number;
}

export function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
} {
  const keyId = (
    process.env.RAZORPAY_KEY_ID ??
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ??
    ""
  ).trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET ?? "").trim();

  if (
    !keyId ||
    !keySecret ||
    keyId.includes("REPLACE_ME") ||
    keySecret.includes("REPLACE_ME")
  ) {
    throw new Error("Razorpay payment gateway is not configured.");
  }

  return { keyId, keySecret };
}

function getRazorpayAuthHeader(): string {
  const { keyId, keySecret } = getRazorpayCredentials();
  const encoded = Buffer.from(`${keyId}:${keySecret}`, "utf8").toString("base64");
  return `Basic ${encoded}`;
}

/**
 * Verifies Razorpay Checkout payment signature:
 * HMAC-SHA256(orderId + "|" + paymentId, keySecret)
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secretKey: string;
}): boolean {
  const { orderId, paymentId, signature, secretKey } = params;
  if (!orderId || !paymentId || !signature || !secretKey) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secretKey)
    .update(`${orderId}|${paymentId}`, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies Razorpay Webhook signature (`x-razorpay-signature`):
 * HMAC-SHA256(rawBody, webhookSecret)
 */
export function verifyRazorpayWebhookSignature(params: {
  signature: string | null;
  rawBody: string;
  secretKey: string;
}): boolean {
  const { signature, rawBody, secretKey } = params;
  if (!signature || !rawBody || !secretKey) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", secretKey)
    .update(rawBody, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function createRazorpayOrder(
  input: RazorpayOrderInput
): Promise<RazorpayOrderResponse> {
  const authHeader = getRazorpayAuthHeader();

  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: Math.max(100, Math.round(input.amountPaise)),
      currency: input.currency || "INR",
      receipt: input.receipt.slice(0, 40),
      notes: input.notes ?? {},
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Unable to create payment order (${response.status}): ${errText}`);
  }

  return (await response.json()) as RazorpayOrderResponse;
}

export async function fetchRazorpayOrder(
  orderId: string
): Promise<RazorpayOrderResponse> {
  const authHeader = getRazorpayAuthHeader();

  const response = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`,
    {
      method: "GET",
      headers: {
        Authorization: authHeader,
      },
      cache: "no-store",
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Unable to verify payment order (${response.status}): ${errText}`);
  }

  return (await response.json()) as RazorpayOrderResponse;
}

export function addBillingCycleDuration(
  startDate: Date,
  cycle: "quarterly" | "semi_annual" | "annual"
): Date {
  const next = new Date(startDate.getTime());
  if (cycle === "quarterly") {
    next.setUTCMonth(next.getUTCMonth() + 3);
  } else if (cycle === "semi_annual") {
    next.setUTCMonth(next.getUTCMonth() + 6);
  } else {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  }
  return next;
}
