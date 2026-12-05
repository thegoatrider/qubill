import { DashboardShell } from "@/components/dashboard/DashboardShell";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { hasActiveSoftwareAccess } from "@/lib/licensing";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { appName, billingAppUrl } = getAppConfig();
  const ctx = await loadDashboardContext();

  const access = hasActiveSoftwareAccess({
    isPlatformAdmin: Boolean(ctx.profile?.is_platform_admin),
    orgStatus: ctx.organization?.status ?? "active",
    subscriptionStatus: ctx.subscription?.status ?? null,
    trialClaimed: ctx.subscription?.trial_claimed ?? true,
    trialEndsAt: ctx.subscription?.trial_ends_at ?? null,
    currentPeriodEnd: ctx.subscription?.current_period_end ?? null,
    licenseStatus: ctx.license?.status ?? null,
    licenseExpiresAt: ctx.license?.expires_at ?? null,
  });

  return (
    <DashboardShell
      appName={appName}
      organizationName={ctx.organization?.name ?? "Your Restaurant"}
      userEmail={ctx.userEmail}
      billingAppUrl={billingAppUrl}
      isPlatformAdmin={Boolean(ctx.profile?.is_platform_admin)}
      softwareAccessAllowed={access.allowed}
    >
      {children}
    </DashboardShell>
  );
}
