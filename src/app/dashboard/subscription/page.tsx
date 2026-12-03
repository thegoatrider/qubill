import type { Metadata } from "next";
import { SubscriptionManager } from "@/components/dashboard/SubscriptionManager";
import {
  getAppConfig,
  isRazorpayConfigured,
  isRazorpayLiveMode,
} from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { getActivePlans } from "@/lib/plans";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Subscription & Billing",
};

export default async function SubscriptionPage() {
  const { appName } = getAppConfig();
  const [ctx, { plans }] = await Promise.all([
    loadDashboardContext(),
    getActivePlans(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Billing & Plans
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Subscription & Invoices
        </h1>
      </div>

      {ctx.organization ? (
        <SubscriptionManager
          appName={appName}
          organizationId={ctx.organization.id}
          organizationName={ctx.organization.name}
          userEmail={ctx.userEmail}
          userPhone={ctx.profile?.phone ?? ""}
          subscription={ctx.subscription}
          plans={plans}
          payments={ctx.payments}
          invoices={ctx.invoices}
          razorpayConfigured={isRazorpayConfigured()}
          razorpayLiveMode={isRazorpayLiveMode()}
        />
      ) : (
        <p className="text-sm text-slate-600">Organization not found.</p>
      )}
    </div>
  );
}
