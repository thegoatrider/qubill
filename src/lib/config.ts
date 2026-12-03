export interface AppConfig {
  appName: string;
  tagline: string;
  supportEmail: string;
  whatsappNumber: string;
  whatsappMessage: string;
}

export function getAppConfig(): AppConfig {
  return {
    appName: process.env.NEXT_PUBLIC_APP_NAME?.trim() || "CounterOS",
    tagline:
      process.env.NEXT_PUBLIC_APP_TAGLINE?.trim() ||
      "Fast, GST-ready billing software for retail shops, cafes, and growing outlets.",
    supportEmail:
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "support@example.com",
    whatsappNumber: (
      process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || "919999999999"
    ).replace(/\D/g, ""),
    whatsappMessage:
      process.env.NEXT_PUBLIC_WHATSAPP_MESSAGE?.trim() ||
      "Hi! I would like to know more about the 2-month free trial.",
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
