import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock, Sparkles } from "lucide-react";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";
import { hasActiveSoftwareAccess } from "@/lib/licensing";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Software & PWA Install",
};

export default async function SoftwarePage() {
  const { appName, billingAppUrl } = getAppConfig();
  const ctx = await loadDashboardContext();
  const currentVersion =
    ctx.appVersions.find((v) => v.is_current) ?? ctx.appVersions[0] ?? null;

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
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
          Billing Web Application
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Software Access & PWA Installation
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Open the restaurant billing web app and install it on your counter
          devices as a Progressive Web App.
        </p>
      </div>

      {access.allowed ? (
        <PwaInstallPrompt
          appName={appName}
          billingAppUrl={billingAppUrl}
          sourcePage="/dashboard/software"
          currentVersion={currentVersion?.version ?? "1.0.0"}
        />
      ) : (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-2xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {access.reason === "trial_not_claimed"
                    ? `Claim Your 45-Day Free Trial to Launch ${appName}`
                    : `Payment Required to Launch ${appName}`}
                </h2>
                <p className="mt-1 text-sm text-slate-700">
                  {access.reason === "trial_not_claimed"
                    ? `Choose a plan or claim your 45-day free trial first to unlock ${appName} POS billing for your counters.`
                    : `Your 45-day free trial is up and payment is required to continue using ${appName} POS. Your historical records remain safe.`}
                </p>
              </div>
            </div>

            <Link
              href="/dashboard/subscription"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <span>
                {access.reason === "trial_not_claimed"
                  ? "View Plans & Claim 45-Day Trial"
                  : "Choose a Plan & Pay"}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      {/* Current Version & Changelog from app_versions table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Current Release & Changelog
            </h2>
          </div>
          {currentVersion ? (
            <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-800">
              v{currentVersion.version} ({currentVersion.channel})
            </span>
          ) : null}
        </div>

        {ctx.appVersions.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No release notes published yet.
          </p>
        ) : (
          <div className="mt-5 space-y-6 divide-y divide-slate-100">
            {ctx.appVersions.map((ver) => (
              <article key={ver.id} className="pt-5 first:pt-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900">
                    v{ver.version}
                  </span>
                  {ver.is_current ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      Latest
                    </span>
                  ) : null}
                  <span className="text-xs text-slate-500">
                    Published{" "}
                    {new Date(ver.published_at).toLocaleDateString("en-IN")}
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">
                  {ver.release_notes}
                </p>
                {ver.changelog.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 text-xs text-slate-700">
                    {ver.changelog.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
