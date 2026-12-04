import type { Metadata } from "next";
import { SubscriptionManager } from "@/components/dashboard/SubscriptionManager";
import {
  isCashfreeConfigured,
  isCashfreeProductionMode,
} from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { getActivePlans } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Subscription & Billing",
};

interface SubscriptionPageProps {
  searchParams: Promise<{ order_id?: string }>;
}

export default async function SubscriptionPage({
  searchParams,
}: SubscriptionPageProps) {
  const [ctx, { plans }, params] = await Promise.all([
    loadDashboardContext(),
    getActivePlans(),
    searchParams,
  ]);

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
          organizationId={ctx.organization.id}
          subscription={ctx.subscription}
          plans={plans}
          payments={ctx.payments}
          invoices={ctx.invoices}
          cashfreeConfigured={isCashfreeConfigured()}
          cashfreeProductionMode={isCashfreeProductionMode()}
          returnedOrderId={params.order_id}
        />
      ) : (
        <p className="text-sm text-slate-600">Organization not found.</p>
      )}
    </div>
  );
}
