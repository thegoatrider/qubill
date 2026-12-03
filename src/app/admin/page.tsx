import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldAlert, ShieldCheck } from "lucide-react";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { requirePlatformAdmin } from "@/lib/auth-server";
import { getAppConfig } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  AppVersion,
  AuditLog,
  Device,
  Organization,
  Outlet,
  Payment,
  Plan,
  Subscription,
  SupportTicket,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Platform Administration",
};

export default async function AdminPage() {
  const { appName } = getAppConfig();
  const adminCtx = await requirePlatformAdmin();

  if (!adminCtx) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            403 — Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            This portal is restricted to verified platform administrators.
            Access is enforced server-side.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Customer Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  const admin = createAdminClient();
  const [
    orgsRes,
    outletsRes,
    subsRes,
    paymentsRes,
    devicesRes,
    plansRes,
    versionsRes,
    ticketsRes,
    auditRes,
  ] = await Promise.all([
    admin.from("organizations").select("*").order("created_at", { ascending: false }).limit(200),
    admin.from("outlets").select("*").limit(500),
    admin.from("subscriptions").select("*").limit(200),
    admin.from("payments").select("*").order("created_at", { ascending: false }).limit(200),
    admin.from("devices").select("*").order("last_active_at", { ascending: false }).limit(500),
    admin.from("plans").select("*").order("sort_order", { ascending: true }),
    admin.from("app_versions").select("*").order("published_at", { ascending: false }).limit(20),
    admin.from("support_tickets").select("*").order("created_at", { ascending: false }).limit(100),
    admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(50),
  ]);

  const plans: Plan[] = (plansRes.data ?? []).map((p) => ({
    ...p,
    features: Array.isArray(p.features) ? p.features.map(String) : [],
  }));
  const appVersions: AppVersion[] = (versionsRes.data ?? []).map((v) => ({
    ...v,
    changelog: Array.isArray(v.changelog) ? v.changelog.map(String) : [],
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-sm font-bold leading-tight">
                {appName} Platform Admin
              </h1>
              <p className="text-xs text-slate-400">
                Signed in as {adminCtx.user.email}
              </p>
            </div>
          </div>

          <Link
            href="/dashboard"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Owner Dashboard</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <AdminConsole
          organizations={(orgsRes.data as Organization[] | null) ?? []}
          outlets={(outletsRes.data as Outlet[] | null) ?? []}
          subscriptions={(subsRes.data as Subscription[] | null) ?? []}
          payments={(paymentsRes.data as Payment[] | null) ?? []}
          devices={(devicesRes.data as Device[] | null) ?? []}
          plans={plans}
          appVersions={appVersions}
          tickets={(ticketsRes.data as SupportTicket[] | null) ?? []}
          auditLogs={(auditRes.data as AuditLog[] | null) ?? []}
        />
      </main>
    </div>
  );
}
