import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ExternalLink,
  LogOut,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { getAdminDataClient, requirePlatformAdmin } from "@/lib/auth-server";
import { getAppConfig } from "@/lib/config";
import type { ManualSubscriptionRecord } from "@/lib/manual-subscriptions";
import type {
  AppVersion,
  AuditLog,
  Device,
  Invoice,
  Organization,
  OrganizationMember,
  Outlet,
  Payment,
  Plan,
  Profile,
  SoftwareDownload,
  Subscription,
  SupportTicket,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Platform Administration & Reports",
};

export default async function AdminPage() {
  const { appName, billingAppUrl } = getAppConfig();
  const adminCtx = await requirePlatformAdmin();

  if (!adminCtx) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-slate-900 p-8 text-center text-slate-100 shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/15 text-red-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-white">
            403 — Administrator Access Required
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            This portal is restricted to verified platform administrators.
            Access is enforced server-side.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/admin/login"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin Login</span>
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 px-4 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Customer Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const admin = await getAdminDataClient();
  const [
    profilesRes,
    membershipsRes,
    orgsRes,
    outletsRes,
    subsRes,
    manualSubsRes,
    paymentsRes,
    invoicesRes,
    devicesRes,
    downloadsRes,
    plansRes,
    versionsRes,
    ticketsRes,
    auditRes,
  ] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, email, phone, is_platform_admin, created_at, updated_at")
      .order("created_at", { ascending: false })
      .limit(500),
    admin
      .from("organization_members")
      .select("organization_id, user_id, role, status, created_at")
      .limit(1000),
    admin
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500),
    admin.from("outlets").select("*").limit(1000),
    admin.from("subscriptions").select("*").limit(500),
    admin
      .from("manual_subscriptions")
      .select("*")
      .order("expires_at", { ascending: true })
      .limit(1000),
    admin
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500),
    admin
      .from("invoices")
      .select("*")
      .order("issued_at", { ascending: false })
      .limit(500),
    admin
      .from("devices")
      .select("*")
      .order("last_active_at", { ascending: false })
      .limit(1000),
    admin
      .from("software_downloads")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(1000),
    admin.from("plans").select("*").order("sort_order", { ascending: true }),
    admin
      .from("app_versions")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(20),
    admin
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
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
      <header className="border-b border-slate-200 bg-slate-900 text-white print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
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

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={billingAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <span>Qubilling Demo</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            <Link
              href="/dashboard"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Owner Dashboard</span>
            </Link>

            <form action="/auth/signout?next=/admin/login" method="post">
              <button
                type="submit"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <AdminConsole
          adminUserId={adminCtx.user.id}
          adminEmail={adminCtx.user.email ?? adminCtx.profile.email}
          billingAppUrl={billingAppUrl}
          profiles={(profilesRes.data as Profile[] | null) ?? []}
          memberships={
            (membershipsRes.data as OrganizationMember[] | null) ?? []
          }
          organizations={(orgsRes.data as Organization[] | null) ?? []}
          outlets={(outletsRes.data as Outlet[] | null) ?? []}
          subscriptions={(subsRes.data as Subscription[] | null) ?? []}
          manualSubscriptions={
            manualSubsRes.error
              ? []
              : ((manualSubsRes.data as ManualSubscriptionRecord[] | null) ?? [])
          }
          payments={(paymentsRes.data as Payment[] | null) ?? []}
          invoices={(invoicesRes.data as Invoice[] | null) ?? []}
          devices={(devicesRes.data as Device[] | null) ?? []}
          downloads={
            downloadsRes.error
              ? []
              : ((downloadsRes.data as SoftwareDownload[] | null) ?? [])
          }
          plans={plans}
          appVersions={appVersions}
          tickets={(ticketsRes.data as SupportTicket[] | null) ?? []}
          auditLogs={(auditRes.data as AuditLog[] | null) ?? []}
        />
      </main>
    </div>
  );
}
