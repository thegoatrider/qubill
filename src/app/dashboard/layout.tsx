import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { appName, billingAppUrl } = getAppConfig();
  const ctx = await loadDashboardContext();

  return (
    <DashboardShell
      appName={appName}
      organizationName={ctx.organization?.name ?? "Your Restaurant"}
      userEmail={ctx.userEmail}
      billingAppUrl={billingAppUrl}
      isPlatformAdmin={Boolean(ctx.profile?.is_platform_admin)}
    >
      {children}
    </DashboardShell>
  );
}
