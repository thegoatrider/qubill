import type { Metadata } from "next";
import { CheckCircle2, Sparkles } from "lucide-react";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Software & PWA Install",
};

export default async function SoftwarePage() {
  const { appName, billingAppUrl } = getAppConfig();
  const ctx = await loadDashboardContext();
  const currentVersion =
    ctx.appVersions.find((v) => v.is_current) ?? ctx.appVersions[0] ?? null;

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

      <PwaInstallPrompt
        appName={appName}
        billingAppUrl={billingAppUrl}
        sourcePage="/dashboard/software"
        currentVersion={currentVersion?.version ?? "1.0.0"}
      />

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
