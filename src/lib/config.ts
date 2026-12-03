export interface AppConfig {
  appName: string;
  companyName: string;
  tagline: string;
  siteUrl: string;
  billingAppUrl: string;
  supportEmail: string;
  whatsappNumber: string;
  whatsappMessage: string;
  gstRatePercent: number;
  sellerGstin: string;
  sellerStateCode: string;
}

export function getAppConfig(): AppConfig {
  const gstRaw = Number(process.env.GST_RATE_PERCENT ?? "18");
  return {
    appName: process.env.NEXT_PUBLIC_APP_NAME?.trim() || "CounterOS",
    companyName:
      process.env.NEXT_PUBLIC_COMPANY_NAME?.trim() ||
      "CounterOS Technologies Pvt. Ltd.",
    tagline:
      process.env.NEXT_PUBLIC_APP_TAGLINE?.trim() ||
      "Fast, GST-ready restaurant billing, outlet management, and cloud POS built for growing hospitality brands.",
    siteUrl: (
      process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000"
    ).replace(/\/$/, ""),
    billingAppUrl: (
      process.env.NEXT_PUBLIC_BILLING_APP_URL?.trim() ||
      "https://app.example.com"
    ).replace(/\/$/, ""),
    supportEmail:
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "support@example.com",
    whatsappNumber: (
      process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || "919999999999"
    ).replace(/\D/g, ""),
    whatsappMessage:
      process.env.NEXT_PUBLIC_WHATSAPP_MESSAGE?.trim() ||
      "Hi! I would like to know more about the 60-day free trial for restaurant billing.",
    gstRatePercent: Number.isFinite(gstRaw) && gstRaw >= 0 ? gstRaw : 18,
    sellerGstin: process.env.SELLER_GSTIN?.trim() || "",
    sellerStateCode: process.env.SELLER_STATE_CODE?.trim() || "29",
  };
}

export function buildWhatsAppUrl(customMessage?: string): string {
  const { whatsappNumber, whatsappMessage } = getAppConfig();
  const text = encodeURIComponent(customMessage || whatsappMessage);
  return `https://wa.me/${whatsappNumber}?text=${text}`;
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(
    url &&
      key &&
      !url.includes("YOUR_PROJECT_REF") &&
      !key.includes("YOUR_SUPABASE_ANON_KEY")
  );
}

export function isServiceRoleConfigured(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(key && !key.includes("YOUR_SUPABASE_SERVICE_ROLE_KEY"));
}

export function isRazorpayConfigured(): boolean {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return Boolean(
    keyId &&
      keySecret &&
      !keyId.includes("REPLACE_ME") &&
      !keySecret.includes("REPLACE_ME")
  );
}

export function isRazorpayLiveMode(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID?.trim().startsWith("rzp_live_"));
}

export function isResendConfigured(): boolean {
  const key = process.env.RESEND_API_KEY?.trim();
  return Boolean(key && key.startsWith("re_"));
}

export function sanitizeNextPath(nextPath?: string | null): string {
  if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return "/dashboard";
  }
  return nextPath;
}
