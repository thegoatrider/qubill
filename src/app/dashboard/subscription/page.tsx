import type { Metadata } from "next";
import { SubscriptionManager } from "@/components/dashboard/SubscriptionManager";
import { getAppConfig, isRazorpayConfigured } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { getActivePlans } from "@/lib/plans";
import type { BillingCycle } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Subscription & Billing",
};

interface SubscriptionPageProps {
  searchParams: Promise<{ plan?: string; cycle?: string }>;
}

export default async function SubscriptionPage({
  searchParams,
}: SubscriptionPageProps) {
  const { appName } = getAppConfig();
  const [ctx, { plans }, params] = await Promise.all([
    loadDashboardContext(),
    getActivePlans(),
    searchParams,
  ]);

  const initialCycle: BillingCycle | undefined =
    params.cycle === "quarterly" ||
    params.cycle === "semi_annual" ||
    params.cycle === "annual"
      ? params.cycle
      : undefined;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Billing &amp; Plans
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Subscription &amp; Invoices
        </h1>
      </div>

      {ctx.organization ? (
        <SubscriptionManager
          appName={appName}
          organizationId={ctx.organization.id}
          subscription={ctx.subscription}
          plans={plans}
          payments={ctx.payments}
          invoices={ctx.invoices}
          paymentsAvailable={isRazorpayConfigured()}
          initialPlanSlug={params.plan}
          initialCycle={initialCycle}
        />
      ) : (
        <p className="text-sm text-slate-600">Organization not found.</p>
      )}
    </div>
  );
}
