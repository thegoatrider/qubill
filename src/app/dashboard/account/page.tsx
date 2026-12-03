import type { Metadata } from "next";
import { AccountManager } from "@/components/dashboard/AccountManager";
import { loadDashboardContext } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Account & Security",
};

export default async function AccountPage() {
  const ctx = await loadDashboardContext();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Settings
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Account & Security
        </h1>
      </div>

      <AccountManager
        userId={ctx.userId}
        email={ctx.userEmail}
        initialFullName={ctx.profile?.full_name ?? ""}
        initialPhone={ctx.profile?.phone ?? ""}
      />
    </div>
  );
}
