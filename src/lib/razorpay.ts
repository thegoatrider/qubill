import crypto from "node:crypto";

export interface RazorpayOrderInput {
  amountPaise: number;
  currency?: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
}

export function computePaymentSignature(
  orderId: string,
  paymentId: string,
  keySecret: string
): string {
  return crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

export function verifyPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) {
    return false;
  }
  const expected = computePaymentSignature(orderId, paymentId, keySecret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature.trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function computeWebhookSignature(
  rawBody: string,
  webhookSecret: string
): string {
  return crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");
}

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string
): boolean {
  if (!rawBody || !signatureHeader || !webhookSecret) {
    return false;
  }
  const expected = computeWebhookSignature(rawBody, webhookSecret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signatureHeader.trim(), "utf8");
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function createRazorpayOrder(
  input: RazorpayOrderInput
): Promise<RazorpayOrderResponse> {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  if (
    !keyId ||
    !keySecret ||
    keyId.includes("REPLACE_ME") ||
    keySecret.includes("REPLACE_ME")
  ) {
    throw new Error(
      "Razorpay credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not configured."
    );
  }

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.amountPaise,
      currency: input.currency || "INR",
      receipt: input.receipt.slice(0, 40),
      notes: input.notes ?? {},
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Razorpay order creation failed (${response.status}): ${errText}`);
  }

  return (await response.json()) as RazorpayOrderResponse;
}

export function addBillingCycleDuration(
  startDate: Date,
  cycle: "monthly" | "quarterly" | "annual"
): Date {
  const next = new Date(startDate.getTime());
  if (cycle === "monthly") {
    next.setUTCMonth(next.getUTCMonth() + 1);
  } else if (cycle === "quarterly") {
    next.setUTCMonth(next.getUTCMonth() + 3);
  } else {
    next.setUTCFullYear(next.getUTCFullYear() + 1);
  }
  return next;
}
