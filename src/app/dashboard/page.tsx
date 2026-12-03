import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarClock,
  Download,
  Laptop,
  LogOut,
  ReceiptText,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { OutletCard } from "@/components/dashboard/OutletCard";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getAppConfig } from "@/lib/config";
import { calculateTrialCountdown } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";
import type { Organization, Outlet, Trial } from "@/lib/types";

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

export default async function DashboardPage() {
  const { appName } = getAppConfig();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: orgRows }, { data: outletRows }, { data: trialRows }] =
    await Promise.all([
      supabase
        .from("organizations")
        .select("id, owner_id, name, created_at, updated_at")
        .order("created_at", { ascending: true })
        .limit(1),
      supabase
        .from("outlets")
        .select(
          "id, organization_id, name, code, city, address, phone, is_primary, created_at, updated_at"
        )
        .order("is_primary", { ascending: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("trials")
        .select(
          "id, organization_id, plan_slug, status, started_at, trial_ends_at, created_at, updated_at"
        )
        .order("created_at", { ascending: true })
        .limit(1),
    ]);

  const organization = (orgRows?.[0] ?? null) as Organization | null;
  const primaryOutlet = (outletRows?.[0] ?? null) as Outlet | null;
  const trial = (trialRows?.[0] ?? null) as Trial | null;

  const countdown = trial
    ? calculateTrialCountdown(trial.started_at, trial.trial_ends_at, trial.status)
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-slate-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <ReceiptText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <span className="block text-sm font-bold leading-tight">
                {appName}
              </span>
              <span className="block text-xs font-normal text-slate-500">
                {organization?.name ?? "Owner Dashboard"}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:inline">
              {user.email}
            </span>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
            Owner Dashboard
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {organization?.name ?? "Your workspace"}
          </h1>
          <p className="text-sm text-slate-600">
            Signed in as {user.email} · Workspace isolated with Row-Level
            Security
          </p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {/* Trial Status Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    2-month free trial
                  </h2>
                  <p className="text-xs text-slate-500">
                    Selected tier:{" "}
                    <span className="font-semibold capitalize text-slate-700">
                      {trial?.plan_slug ?? "growth"}
                    </span>
                  </p>
                </div>
              </div>

              {countdown ? (
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                    countdown.isExpired
                      ? "bg-amber-100 text-amber-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {countdown.displayStatus}
                </span>
              ) : null}
            </div>

            {trial && countdown ? (
              <div className="mt-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold tracking-tight text-slate-900">
                      {countdown.daysLeft}
                    </span>
                    <span className="text-sm font-medium text-slate-600">
                      {countdown.daysLeft === 1 ? "day left" : "days left"} of{" "}
                      {countdown.totalDays} days
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    Ends on{" "}
                    <strong className="font-semibold text-slate-800">
                      {formatDate(trial.trial_ends_at)}
                    </strong>
                  </span>
                </div>

                <div
                  className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                  aria-valuenow={countdown.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Trial days remaining"
                >
                  <div
                    className={`h-full rounded-full transition-all ${
                      countdown.isExpired ? "bg-amber-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${countdown.progressPercent}%` }}
                  />
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="text-slate-500">Started</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {formatDate(trial.started_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Trial ends</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {formatDate(trial.trial_ends_at)}
                    </dd>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <dt className="text-slate-500">Billing status</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      No card required
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-600">
                No trial record found for this organization yet.
              </p>
            )}
          </section>

          {/* Placeholder Download / Install Card */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Download className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                  Coming soon
                </span>
              </div>

              <h2 className="mt-4 text-base font-bold text-slate-900">
                Download / install POS
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                Desktop and mobile counter installers for {appName} will be
                available here once packaging is published.
              </p>

              <div className="mt-4 space-y-2 text-xs text-slate-600">
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                    <Laptop className="h-4 w-4 text-slate-500" aria-hidden="true" />
                    Windows & macOS Desktop
                  </span>
                  <span className="text-[11px] text-slate-500">Placeholder</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                    <Smartphone
                      className="h-4 w-4 text-slate-500"
                      aria-hidden="true"
                    />
                    Android POS & Mobile
                  </span>
                  <span className="text-[11px] text-slate-500">Placeholder</span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled
                className="inline-flex min-h-11 w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl bg-slate-200 px-4 text-sm font-semibold text-slate-500"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Installer coming soon</span>
              </button>
              <WhatsAppButton
                label="Need setup help?"
                message={`Hi! I just created my ${appName} trial account for ${organization?.name ?? "my shop"} and have a question about installation.`}
                className="min-h-10 w-full py-2 text-xs"
              />
            </div>
          </section>
        </div>

        {/* Outlet Details */}
        <div className="mt-6">
          {primaryOutlet ? (
            <OutletCard
              outlet={primaryOutlet}
              organizationName={organization?.name ?? "My Business"}
            />
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-2xs">
              No outlet has been provisioned for your organization yet.
            </section>
          )}
        </div>

        {/* Security footer note */}
        <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck
            className="h-4 w-4 shrink-0 text-emerald-600"
            aria-hidden="true"
          />
          <span>
            Organization ID:{" "}
            <code className="font-mono text-slate-700">
              {organization?.id ?? "—"}
            </code>{" "}
            · Protected by Postgres Row-Level Security.
          </span>
        </div>
      </main>
    </div>
  );
}
