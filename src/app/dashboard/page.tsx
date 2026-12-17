import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  ExternalLink,
  MonitorSmartphone,
  ShieldCheck,
  User,
} from "lucide-react";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import {
  computeLiveSubscriptionStatus,
  hasActiveSoftwareAccess,
} from "@/lib/licensing";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Owner Dashboard",
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export default async function DashboardOverviewPage() {
  const { billingAppUrl } = getAppConfig();
  const ctx = await loadDashboardContext();

  const sub = ctx.subscription;
  const now = new Date();
  const isAdmin = Boolean(ctx.profile?.is_platform_admin);

  const access = hasActiveSoftwareAccess(
    {
      isPlatformAdmin: isAdmin,
      orgStatus: ctx.organization?.status ?? "active",
      subscriptionStatus: sub?.status ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      licenseStatus: ctx.license?.status ?? null,
      licenseExpiresAt: ctx.license?.expires_at ?? null,
    },
    now
  );

  const liveStatus = isAdmin ? "active" : computeLiveSubscriptionStatus(sub, now);
  const hasPaidBefore = ctx.payments.some((p) => p.status === "captured");
  const isExpiredAfterPaying = !access.allowed && (hasPaidBefore || liveStatus === "expired");

  const daysRemaining =
    access.allowed && sub?.current_period_end
      ? Math.max(
          0,
          Math.ceil(
            (new Date(sub.current_period_end).getTime() - now.getTime()) /
              86_400_000
          )
        )
      : 0;

  const statusLabel = isAdmin
    ? "Admin / Demo Engine"
    : access.allowed
      ? daysRemaining <= 7 && sub?.current_period_end
        ? "Expiring Soon"
        : "Active Subscription"
      : isExpiredAfterPaying
        ? "Subscription Expired"
        : "Payment Required";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
            Overview
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {ctx.organization?.name ?? "Your Restaurant"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Owner:{" "}
            <strong className="font-medium text-slate-900">
              {ctx.profile?.full_name || ctx.userEmail}
            </strong>{" "}
            {ctx.profile?.phone ? `· ${ctx.profile.phone}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {access.allowed ? (
            <a
              href={billingAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <span>Open Billing App</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : null}
          <Link
            href="/dashboard/subscription"
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold ${
              access.allowed
                ? "border border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
                : "bg-amber-500 text-slate-950 shadow-xs hover:bg-amber-400"
            }`}
          >
            <span>
              {access.allowed
                ? "Manage / Upgrade Plan"
                : isExpiredAfterPaying
                  ? "Recharge Now"
                  : "Choose Plan & Pay"}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {!access.allowed ? (
        <section
          className={`rounded-2xl border p-5 shadow-2xs ${
            isExpiredAfterPaying
              ? "border-red-300 bg-red-50"
              : "border-amber-300 bg-amber-50"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {isExpiredAfterPaying
                  ? "Your subscription has expired"
                  : "Complete payment to activate your account"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-700">
                {isExpiredAfterPaying
                  ? `Your plan expired${
                      sub?.current_period_end
                        ? ` on ${formatDate(sub.current_period_end)}`
                        : ""
                    }. Please recharge via Razorpay to restore access to Qubill POS. Your restaurant data remains safe.`
                  : "Select a plan and billing duration and complete payment via Razorpay. Your account and POS access activate immediately upon confirmation."}
              </p>
            </div>
            <Link
              href="/dashboard/subscription"
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <span>
                {isExpiredAfterPaying ? "Recharge & Renew" : "Choose a Plan & Pay"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      ) : null}

      {/* Quick Overview & Actions */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Status</span>
            <CalendarClock
              className={`h-4 w-4 ${
                access.allowed ? "text-emerald-600" : "text-red-500"
              }`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900">{statusLabel}</p>
          <p className="mt-1 text-xs text-slate-500 capitalize">
            Plan:{" "}
            {access.allowed || hasPaidBefore
              ? `${sub?.plan_slug ?? "growth"} (${sub?.billing_cycle ?? "monthly"})`
              : "Not activated yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Period Remaining</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {access.allowed ? `${daysRemaining} days` : "0 days"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {access.allowed && sub?.current_period_end
              ? `Valid until ${formatDate(sub.current_period_end)}`
              : isExpiredAfterPaying && sub?.current_period_end
                ? `Expired ${formatDate(sub.current_period_end)}`
                : "Awaiting Razorpay payment"}
          </p>
        </div>

        {access.allowed ? (
          <a
            href={billingAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-emerald-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Qubilling App</span>
              <ExternalLink className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900">Launch POS</p>
            <p className="mt-1 text-xs font-medium text-emerald-700">
              Open Qubilling web app →
            </p>
          </a>
        ) : (
          <Link
            href="/dashboard/subscription"
            className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-2xs transition hover:border-amber-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-amber-800">
              <span>Qubilling App</span>
              <ArrowRight className="h-4 w-4 text-amber-700" aria-hidden="true" />
            </div>
            <p className="mt-2 text-lg font-bold text-slate-900">Locked</p>
            <p className="mt-1 text-xs font-medium text-amber-800">
              {isExpiredAfterPaying ? "Recharge to unlock →" : "Pay to activate →"}
            </p>
          </Link>
        )}

        <Link
          href="/dashboard/software"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Android APK &amp; Desktop</span>
            <MonitorSmartphone className="h-4 w-4 text-slate-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900">Download</p>
          <p className="mt-1 text-xs font-medium text-emerald-700">
            Get APK &amp; installer →
          </p>
        </Link>
      </div>

      {/* Owner & Organization Summary */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <User className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Owner &amp; Organization
            </h2>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Restaurant name</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {ctx.organization?.name ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Owner email</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {ctx.userEmail}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Organization ID</dt>
              <dd className="mt-0.5 font-mono text-xs text-slate-700">
                {ctx.organization?.id ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">License status</dt>
              <dd className="mt-0.5 font-medium capitalize text-slate-900">
                {access.allowed ? "Active (Paid)" : isExpiredAfterPaying ? "Expired" : "Inactive"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Primary Outlet
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {ctx.outlets.length} {ctx.outlets.length === 1 ? "outlet" : "outlets"}
            </span>
          </div>
          {ctx.outlets[0] ? (
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Name</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {ctx.outlets[0].name}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Code</dt>
                <dd className="mt-0.5 font-mono text-xs text-slate-700">
                  {ctx.outlets[0].code}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">City / Address</dt>
                <dd className="mt-0.5 text-slate-700">
                  {[ctx.outlets[0].address, ctx.outlets[0].city]
                    .filter(Boolean)
                    .join(", ") || "Not set yet"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Status</dt>
                <dd className="mt-0.5 capitalize text-emerald-700 font-medium">
                  {ctx.outlets[0].status ?? "active"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-4 text-sm text-slate-600">
              No outlets configured yet.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
