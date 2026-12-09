import type { Metadata } from "next";
import { SubscriptionManager } from "@/components/dashboard/SubscriptionManager";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { getActivePlans } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Subscription & Billing",
};

export default async function SubscriptionPage() {
  const { appName, whatsappNumber } = getAppConfig();
  const [ctx, { plans }] = await Promise.all([
    loadDashboardContext(),
    getActivePlans(),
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
          appName={appName}
          organizationId={ctx.organization.id}
          subscription={ctx.subscription}
          manualSubscription={ctx.manualSubscription}
          plans={plans}
          payments={ctx.payments}
          invoices={ctx.invoices}
          paymentsAvailable={false}
          whatsappNumber={whatsappNumber}
          userEmail={ctx.userEmail}
        />
      ) : (
        <p className="text-sm text-slate-600">Organization not found.</p>
      )}
    </div>
  );
}
