import type { Metadata } from "next";
import { CustomerProfileView } from "@/components/dashboard/CustomerProfileView";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "My Profile & Business Details",
};

export default async function ProfilePage() {
  const { billingAppUrl } = getAppConfig();
  const ctx = await loadDashboardContext();

  return (
    <CustomerProfileView
      userId={ctx.userId}
      email={ctx.userEmail}
      billingAppUrl={billingAppUrl}
      profile={ctx.profile}
      organization={ctx.organization}
      subscription={ctx.subscription}
      license={ctx.license}
      devices={ctx.devices}
      invoices={ctx.invoices}
      outletsCount={ctx.outlets.length}
    />
  );
}
