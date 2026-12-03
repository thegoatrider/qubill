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
    monthly_price: 499,
    quarterly_price: 1347,
    annual_price: 4788,
    features: [
      "1 outlet & 2 staff logins",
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
    tagline: "Built for busy retail stores, cafes, and QSR outlets.",
    currency: "INR",
    monthly_price: 999,
    quarterly_price: 2697,
    annual_price: 9588,
    features: [
      "Up to 3 outlets & 10 staff logins",
      "Fast barcode & touch POS billing",
      "Low-stock alerts & inventory sync",
      "Offline-ready desktop & mobile app",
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
    tagline: "For multi-outlet chains needing centralized visibility.",
    currency: "INR",
    monthly_price: 1999,
    quarterly_price: 5397,
    annual_price: 19188,
    features: [
      "Unlimited outlets & role-based staff",
      "Consolidated multi-outlet reports",
      "Custom invoice branding & templates",
      "Dedicated onboarding assistance",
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
        "id, slug, name, tagline, currency, monthly_price, quarterly_price, annual_price, features, is_popular, is_active, sort_order"
      )
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return { plans: FALLBACK_PLANS, source: "fallback" };
    }

    const plans: Plan[] = data.map((row) => ({
      ...row,
      features: Array.isArray(row.features)
        ? row.features.map((item) => String(item))
        : [],
    }));

    return { plans, source: "supabase" };
  } catch {
    return { plans: FALLBACK_PLANS, source: "fallback" };
  }
}
