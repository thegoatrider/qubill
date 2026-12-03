import type { Metadata } from "next";
import { OutletsManager } from "@/components/dashboard/OutletsManager";
import { loadDashboardContext } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Outlets",
};

export default async function OutletsPage() {
  const ctx = await loadDashboardContext();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Locations
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Restaurant Outlets
        </h1>
      </div>

      {ctx.organization ? (
        <OutletsManager
          organizationId={ctx.organization.id}
          organizationName={ctx.organization.name}
          maxOutlets={ctx.organization.max_outlets ?? 3}
          outlets={ctx.outlets}
        />
      ) : (
        <p className="text-sm text-slate-600">Organization not found.</p>
      )}
    </div>
  );
}
