import { createClient as createAnonClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "./config";
import type { Plan } from "./types";

export const FALLBACK_PLANS: Plan[] = [
  {
    id: "fallback-starter",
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
    id: "fallback-growth",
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
    id: "fallback-business",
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

export interface PlansResult {
  plans: Plan[];
  source: "supabase" | "fallback";
}

export async function getActivePlans(): Promise<PlansResult> {
  if (!isSupabaseConfigured()) {
    return { plans: FALLBACK_PLANS, source: "fallback" };
  }

  try {
    const supabase = createAnonClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    const { data, error } = await supabase
      .from("plans")
      .select(
        "id, slug, name, tagline, currency, monthly_price, quarterly_price, annual_price, max_outlets, max_devices, trial_days, gst_rate_percent, features, is_popular, is_active, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return { plans: FALLBACK_PLANS, source: "fallback" };
    }

    const plans: Plan[] = data.map((row) => {
      const fallback = FALLBACK_PLANS.find((f) => f.slug === row.slug);
      return {
        ...row,
        quarterly_price:
          row.slug === "starter" ? 1699 : row.quarterly_price,
        semi_annual_price:
          fallback?.semi_annual_price ?? Math.round(row.quarterly_price * 1.88),
        annual_price: row.slug === "starter" ? 6499 : row.annual_price,
        features: Array.isArray(row.features)
          ? row.features.map((item) => String(item))
          : [],
      };
    });

    return { plans, source: "supabase" };
  } catch {
    return { plans: FALLBACK_PLANS, source: "fallback" };
  }
}
