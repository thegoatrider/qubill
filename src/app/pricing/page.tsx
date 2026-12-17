import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import {
  PricingPageClient,
  type ActiveSubscriptionSummary,
} from "@/components/PricingPageClient";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { PRICING_PLANS } from "@/config/pricing";
import { isRazorpayConfigured, isSupabaseConfigured } from "@/lib/config";
import { computeLiveSubscriptionStatus } from "@/lib/licensing";
import { getActivePlans } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import type { BillingCycle } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing",
};

function resolvePlanName(planSlug: string | null | undefined): string {
  if (!planSlug) return "Growth";
  const matched = PRICING_PLANS.find((p) => p.slug === planSlug);
  if (matched) return matched.name;
  return planSlug.charAt(0).toUpperCase() + planSlug.slice(1);
}

interface PricingUserContext {
  isLoggedIn: boolean;
  organizationId: string | null;
  activeSubscription: ActiveSubscriptionSummary | null;
  expiredAt: string | null;
}

async function loadPricingUserContext(): Promise<PricingUserContext> {
  const empty: PricingUserContext = {
    isLoggedIn: false,
    organizationId: null,
    activeSubscription: null,
    expiredAt: null,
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

    const { data: membership } = await supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!membership?.organization_id) {
      return {
        isLoggedIn: true,
        organizationId: null,
        activeSubscription: null,
        expiredAt: null,
      };
    }

    const [{ data: sub }, { data: capturedPayment }] = await Promise.all([
      supabase
        .from("subscriptions")
        .select("plan_slug, billing_cycle, status, current_period_end")
        .eq("organization_id", membership.organization_id)
        .maybeSingle(),
      supabase
        .from("payments")
        .select("id")
        .eq("organization_id", membership.organization_id)
        .eq("status", "captured")
        .limit(1)
        .maybeSingle(),
    ]);

    const liveStatus = computeLiveSubscriptionStatus(sub);
    const cycle: BillingCycle =
      sub?.billing_cycle === "quarterly" ||
      sub?.billing_cycle === "semi_annual" ||
      sub?.billing_cycle === "annual"
        ? sub.billing_cycle
        : "annual";

    if (liveStatus === "active" && sub) {
      return {
        isLoggedIn: true,
        organizationId: membership.organization_id,
        activeSubscription: {
          planName: resolvePlanName(sub.plan_slug),
          billingCycle: cycle,
          expiresAt: sub.current_period_end ?? null,
        },
        expiredAt: null,
      };
    }

    const isExpired = Boolean(capturedPayment) || liveStatus === "expired";
    return {
      isLoggedIn: true,
      organizationId: membership.organization_id,
      activeSubscription: null,
      expiredAt: isExpired ? (sub?.current_period_end ?? null) : null,
    };
  } catch {
    return empty;
  }
}

export default async function PricingPage() {
  const [{ isLoggedIn, organizationId, activeSubscription, expiredAt }, { plans }] =
    await Promise.all([loadPricingUserContext(), getActivePlans()]);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex-1">
        <PricingPageClient
          plans={plans}
          isLoggedIn={isLoggedIn}
          organizationId={organizationId}
          paymentsAvailable={isRazorpayConfigured()}
          activeSubscription={activeSubscription}
          expiredAt={expiredAt}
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
