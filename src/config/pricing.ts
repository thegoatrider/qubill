import type { Plan } from "@/lib/types";

/**
 * WhatsApp number (digits only, with country code) used for plan & renewal CTAs.
 */
export const PRICING_WHATSAPP_NUMBER = "918458976511";

/**
 * Note displayed directly below the pricing plans.
 */
export const UPI_ACTIVATION_NOTE =
  "Pay via UPI after chatting with us. Your account is activated within a few hours.";

/**
 * Placeholder plan prices and details — edit prices here in one place.
 * All prices are in INR (whole rupees).
 */
export const PRICING_PLANS: Plan[] = [
  {
    id: "plan-starter",
    slug: "starter",
    name: "Starter",
    tagline: "For single-counter shops getting off paper bills.",
    currency: "INR",
    monthly_price: 566,
    quarterly_price: 1699,
    semi_annual_price: 3199,
    annual_price: 6499,
    max_outlets: 1,
    max_devices: 2,
    trial_days: 60,
    gst_rate_percent: 18,
    features: [
      "1 outlet & 2 counter devices",
      "Unlimited GST & non-GST invoices",
      "Thermal & WhatsApp receipt sharing",
      "Daily sales & tax summary",
    ],
    is_popular: false,
    is_active: true,
    sort_order: 1,
  },
  {
    id: "plan-growth",
    slug: "growth",
    name: "Growth",
    tagline: "Built for busy restaurants, cafes, and QSR outlets.",
    currency: "INR",
    monthly_price: 1499,
    quarterly_price: 4047,
    semi_annual_price: 7499,
    annual_price: 14388,
    max_outlets: 3,
    max_devices: 6,
    trial_days: 60,
    gst_rate_percent: 18,
    features: [
      "Up to 3 outlets & 6 counter devices",
      "Fast KOT, dine-in, and takeaway POS billing",
      "Low-stock alerts & inventory tracking",
      "Installable PWA for tablets, phones & desktops",
      "Priority WhatsApp support",
    ],
    is_popular: true,
    is_active: true,
    sort_order: 2,
  },
  {
    id: "plan-business",
    slug: "business",
    name: "Business",
    tagline: "For multi-outlet restaurant groups needing central control.",
    currency: "INR",
    monthly_price: 2799,
    quarterly_price: 7557,
    semi_annual_price: 13999,
    annual_price: 26868,
    max_outlets: 25,
    max_devices: 50,
    trial_days: 60,
    gst_rate_percent: 18,
    features: [
      "Up to 25 outlets & 50 counter devices",
      "Role-based staff permissions across outlets",
      "Consolidated multi-outlet sales analytics",
      "Custom GST invoice branding & dedicated onboarding",
    ],
    is_popular: false,
    is_active: true,
    sort_order: 3,
  },
];

interface PlanWhatsAppUrlParams {
  planName: string;
  customerName?: string | null;
  customerEmail?: string | null;
  cycleLabel?: string;
  priceLabel?: string;
  isRenewal?: boolean;
}

export function buildPlanWhatsAppUrl({
  planName,
  customerName,
  customerEmail,
  cycleLabel,
  priceLabel,
  isRenewal = false,
}: PlanWhatsAppUrlParams): string {
  const name = customerName?.trim() || "Not provided";
  const email = customerEmail?.trim() || "Not provided";
  const planDetails =
    cycleLabel && priceLabel
      ? `${planName} (${cycleLabel} - ${priceLabel})`
      : planName;

  const lines = [
    isRenewal
      ? `Hi! I would like to renew my ${planDetails} plan.`
      : `Hi! I would like to subscribe to the ${planDetails} plan.`,
    `Name: ${name}`,
    `Email: ${email}`,
  ];

  const text = encodeURIComponent(lines.join("\n"));
  return `https://wa.me/${PRICING_WHATSAPP_NUMBER}?text=${text}`;
}
