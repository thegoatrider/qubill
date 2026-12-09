import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { AdminSubscriptionsView } from "@/components/admin/AdminSubscriptionsView";
import { getAdminDataClient, requirePlatformAdmin } from "@/lib/auth-server";
import { getAppConfig } from "@/lib/config";
import type { ManualSubscriptionRecord } from "@/lib/manual-subscriptions";
import type { Plan, Profile } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Subscriptions",
};

export default async function AdminSubscriptionsPage() {
  const { appName } = getAppConfig();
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
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/admin/login?next=/admin/subscriptions"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin Login</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const admin = await getAdminDataClient();
  const [profilesRes, manualSubsRes, plansRes] = await Promise.all([
    admin
      .from("profiles")
      .select("id, full_name, email, phone, is_platform_admin, created_at, updated_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    admin
      .from("manual_subscriptions")
      .select("*")
      .order("expires_at", { ascending: true })
      .limit(1000),
    admin.from("plans").select("*").order("sort_order", { ascending: true }),
  ]);

  const plans: Plan[] = (plansRes.data ?? []).map((p) => ({
    ...p,
    features: Array.isArray(p.features) ? p.features.map(String) : [],
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-sm font-bold leading-tight">
                {appName} — Manual Subscriptions
              </h1>
              <p className="text-xs text-slate-400">
                Signed in as {adminCtx.user.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Admin Overview</span>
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
        <AdminSubscriptionsView
          profiles={(profilesRes.data as Profile[] | null) ?? []}
          manualSubscriptions={
            manualSubsRes.error
              ? []
              : ((manualSubsRes.data as ManualSubscriptionRecord[] | null) ?? [])
          }
          plans={plans}
        />
      </main>
    </div>
  );
}
