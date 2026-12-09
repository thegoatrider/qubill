import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import {
  PricingPageClient,
  type ActiveSubscriptionSummary,
} from "@/components/PricingPageClient";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { PRICING_PLANS } from "@/config/pricing";
import { isSupabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import type { BillingCycle } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
};

function resolvePlanName(planSlug: string | null | undefined): string {
  if (!planSlug) return "Active";
  const matched = PRICING_PLANS.find((p) => p.slug === planSlug);
  if (matched) return matched.name;
  return planSlug.charAt(0).toUpperCase() + planSlug.slice(1);
}

interface PricingUserContext {
  customerName: string | null;
  customerEmail: string | null;
  activeSubscription: ActiveSubscriptionSummary | null;
}

async function loadPricingUserContext(): Promise<PricingUserContext> {
  const empty: PricingUserContext = {
    customerName: null,
    customerEmail: null,
    activeSubscription: null,
  };

  if (!isSupabaseConfigured()) {
    return empty;
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return empty;
    }

    const [{ data: profile }, { data: membership }] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, email")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ]);

    const metaName =
      typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : "";
    const customerName = profile?.full_name || metaName || null;
    const customerEmail = profile?.email || user.email || null;

    if (!membership?.organization_id) {
      return { customerName, customerEmail, activeSubscription: null };
    }

    const { data: sub } = await supabase
      .from("subscriptions")
      .select("plan_slug, billing_cycle, status, current_period_end")
      .eq("organization_id", membership.organization_id)
      .maybeSingle();

    const isActiveStatus =
      sub?.status === "active" || sub?.status === "complimentary";
    const notExpired =
      !sub?.current_period_end ||
      new Date(sub.current_period_end).getTime() > Date.now();

    if (!sub || !isActiveStatus || !notExpired) {
      return { customerName, customerEmail, activeSubscription: null };
    }

    const cycle: BillingCycle =
      sub.billing_cycle === "monthly" ||
      sub.billing_cycle === "quarterly" ||
      sub.billing_cycle === "annual"
        ? sub.billing_cycle
        : "annual";

    return {
      customerName,
      customerEmail,
      activeSubscription: {
        planName: resolvePlanName(sub.plan_slug),
        billingCycle: cycle,
        expiresAt: sub.current_period_end ?? null,
      },
    };
  } catch {
    return empty;
  }
}

export default async function PricingPage() {
  const { customerName, customerEmail, activeSubscription } =
    await loadPricingUserContext();

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex-1">
        <PricingPageClient
          plans={PRICING_PLANS}
          customerName={customerName}
          customerEmail={customerEmail}
          activeSubscription={activeSubscription}
        />

        <section className="mx-auto max-w-4xl px-4 py-14 text-center sm:px-6">
          <h2 className="text-xl font-bold text-slate-900">
            Running more than 25 outlets or custom enterprise billing?
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Talk to our team on WhatsApp for custom outlet limits, GST billing,
            and assisted multi-branch onboarding.
          </p>
          <div className="mt-5 flex justify-center">
            <WhatsAppButton label="Contact on WhatsApp" />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
