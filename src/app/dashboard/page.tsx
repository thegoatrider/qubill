import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  ExternalLink,
  MonitorSmartphone,
  ShieldCheck,
  Store,
  User,
} from "lucide-react";
import { OnboardingChecklist } from "@/components/dashboard/OnboardingChecklist";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { hasActiveSoftwareAccess } from "@/lib/licensing";
import { computeSubscriptionState } from "@/lib/manual-subscriptions";
import { calculateTrialCountdown } from "@/lib/pricing";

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
  const legacyTrial = ctx.legacyTrial;
  const trialStart = sub?.trial_started_at ?? legacyTrial?.started_at ?? null;
  const trialEnd = sub?.trial_ends_at ?? legacyTrial?.trial_ends_at ?? null;

  const normalizedStatus: "active" | "expired" | "converted" =
    sub?.status === "active" || sub?.status === "complimentary"
      ? "converted"
      : sub?.status === "expired" || sub?.status === "cancelled"
        ? "expired"
        : legacyTrial?.status ?? "active";

  const countdown =
    trialStart && trialEnd
      ? calculateTrialCountdown(trialStart, trialEnd, normalizedStatus)
      : null;

  const periodCountdown =
    sub?.current_period_start && sub?.current_period_end
      ? calculateTrialCountdown(
          sub.current_period_start,
          sub.current_period_end,
          "active"
        )
      : null;

  const activeDevices = ctx.devices.filter((d) => d.status === "active");
  const activeOutlets = ctx.outlets.filter((o) => (o.status ?? "active") === "active");
  const manualSub = ctx.manualSubscription;
  const manualState = computeSubscriptionState(manualSub);
  const hasActiveManualSub =
    manualState.status === "active" || manualState.status === "trial";

  const baseAccess = hasActiveSoftwareAccess({
    isPlatformAdmin: Boolean(ctx.profile?.is_platform_admin),
    orgStatus: ctx.organization?.status ?? "active",
    subscriptionStatus: ctx.subscription?.status ?? null,
    trialClaimed: ctx.subscription?.trial_claimed ?? true,
    trialEndsAt: ctx.subscription?.trial_ends_at ?? null,
    currentPeriodEnd: ctx.subscription?.current_period_end ?? null,
    licenseStatus: ctx.license?.status ?? null,
    licenseExpiresAt: ctx.license?.expires_at ?? null,
  });
  const access = hasActiveManualSub
    ? {
        allowed: true,
        reason: "ok" as const,
        inGracePeriod: false,
      }
    : baseAccess;
  const orgSettings =
    ctx.organization?.settings && typeof ctx.organization.settings === "object"
      ? ctx.organization.settings
      : {};
  const hasBusinessProfile = Boolean(
    ctx.organization?.gstin?.trim() ||
      (typeof orgSettings.billing_address === "string" &&
        orgSettings.billing_address.trim().length > 0) ||
      (typeof orgSettings.fssai_number === "string" &&
        orgSettings.fssai_number.trim().length > 0)
  );

  const statusLabel = hasActiveManualSub
    ? manualState.status === "trial"
      ? "Trial Active"
      : "Active Subscription"
    : sub?.status === "active"
      ? "Active Subscription"
      : sub?.status === "complimentary"
        ? "Complimentary Access"
        : countdown?.displayStatus ?? "Active Trial";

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
            <span>{access.allowed ? "Upgrade plan" : "Subscribe to Unlock"}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {!access.allowed ? (
        <section
          className={`rounded-2xl border p-5 shadow-2xs ${
            access.reason === "trial_not_claimed"
              ? "border-emerald-200 bg-emerald-50"
              : "border-amber-300 bg-amber-50"
          }`}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {access.reason === "trial_not_claimed"
                  ? "Choose a plan or claim your 45-day free trial to start billing"
                  : "Your 45-day free trial is up — payment is required"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-700">
                {access.reason === "trial_not_claimed"
                  ? "View our plans and click Claim Your 45-Day Free Trial to unlock Qubilling POS for your restaurant."
                  : "Subscribe to a plan to restore access to Qubilling POS. Your restaurant data and historical invoices remain safe."}
              </p>
            </div>
            <Link
              href="/dashboard/subscription"
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <span>
                {access.reason === "trial_not_claimed"
                  ? "View Plans & Claim 45-Day Trial"
                  : "Choose a Plan & Pay"}
              </span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      ) : null}

      {/* Guided Onboarding Checklist */}
      <OnboardingChecklist
        hasOutlet={activeOutlets.length > 0}
        hasBusinessProfile={hasBusinessProfile}
        hasDownloadedSoftware={ctx.hasDownloadedSoftware}
        hasActiveDevice={activeDevices.length > 0}
      />

      {/* Real KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Status</span>
            <CalendarClock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900">{statusLabel}</p>
          <p className="mt-1 text-xs text-slate-500 capitalize">
            Plan:{" "}
            {hasActiveManualSub && manualSub
              ? manualSub.plan_name
              : (sub?.plan_slug ?? legacyTrial?.plan_slug ?? "growth")}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Trial / Period Remaining</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {hasActiveManualSub
              ? `${manualState.daysRemaining ?? 0} days`
              : sub?.status === "active" || sub?.status === "complimentary"
                ? `${periodCountdown?.daysLeft ?? 0} days`
                : `${countdown?.daysLeft ?? 0} days`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {hasActiveManualSub && manualSub
              ? `Valid until ${formatDate(manualSub.expires_at)}`
              : sub?.status === "active" || sub?.status === "complimentary"
                ? `Renews / ends ${formatDate(sub.current_period_end)}`
                : trialEnd
                  ? `Trial ends ${formatDate(trialEnd)}`
                  : "Not scheduled"}
          </p>
        </div>

        <Link
          href="/dashboard/outlets"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Outlets</span>
            <Store className="h-4 w-4 text-slate-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {activeOutlets.length}{" "}
            <span className="text-sm font-normal text-slate-500">
              / {ctx.organization?.max_outlets ?? 3}
            </span>
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">
            Manage outlets →
          </p>
        </Link>

        <Link
          href="/dashboard/devices"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Active Devices</span>
            <MonitorSmartphone className="h-4 w-4 text-slate-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {activeDevices.length}{" "}
            <span className="text-sm font-normal text-slate-500">
              / {ctx.license?.max_devices ?? ctx.organization?.max_devices ?? 6}
            </span>
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">
            Manage devices & licenses →
          </p>
        </Link>
      </div>

      {/* Trial & Subscription Detail Panel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Trial & Subscription Health
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Calculated strictly from database timestamps. Upgrade anytime
              before expiry — your historical billing records always remain
              exportable.
            </p>
          </div>
          <Link
            href="/dashboard/subscription"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <span>Manage subscription</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {countdown ? (
          <div className="mt-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600">
              <span>
                {countdown.daysLeft} of {countdown.totalDays} trial days left
              </span>
              <span>{countdown.progressPercent}% remaining</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full ${
                  countdown.isExpired ? "bg-amber-500" : "bg-emerald-600"
                }`}
                style={{ width: `${countdown.progressPercent}%` }}
              />
            </div>
          </div>
        ) : null}
      </section>

      {/* Owner & Organization Summary */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <User className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Owner & Organization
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
              <dt className="text-xs text-slate-500">License entitlement</dt>
              <dd className="mt-0.5 font-medium capitalize text-slate-900">
                {ctx.license?.entitlement_type ?? "trial"} (
                {ctx.license?.status ?? "active"})
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Primary Outlet
            </h2>
            <Link
              href="/dashboard/outlets"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              View all ({ctx.outlets.length})
            </Link>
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
