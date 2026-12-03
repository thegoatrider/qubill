import type { Metadata } from "next";
import { DevicesManager } from "@/components/dashboard/DevicesManager";
import { loadDashboardContext } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Devices & Licensing",
};

export default async function DevicesPage() {
  const ctx = await loadDashboardContext();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Counters & Entitlements
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Devices & Software Licensing
        </h1>
      </div>

      {ctx.organization ? (
        <DevicesManager
          organizationId={ctx.organization.id}
          outlets={ctx.outlets}
          devices={ctx.devices}
          license={ctx.license}
        />
      ) : (
        <p className="text-sm text-slate-600">Organization not found.</p>
      )}
    </div>
  );
}
