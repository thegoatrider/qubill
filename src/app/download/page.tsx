import type { Metadata } from "next";
import Link from "next/link";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PwaInstallPrompt } from "@/components/PwaInstallPrompt";
import { getAppConfig, isSupabaseConfigured } from "@/lib/config";
import type { AppVersion } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Download & Install PWA",
};

async function getPublishedVersions(): Promise<AppVersion[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const supabase = createAnonClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const { data } = await supabase
      .from("app_versions")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(5);

    return (data ?? []).map((v) => ({
      ...v,
      changelog: Array.isArray(v.changelog) ? v.changelog.map(String) : [],
    }));
  } catch {
    return [];
  }
}

export default async function DownloadPage() {
  const { appName, billingAppUrl } = getAppConfig();
  const versions = await getPublishedVersions();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14 sm:px-6 sm:py-20 space-y-10">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
            Installable Web Application (PWA)
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Install {appName} on your counter in 30 seconds
          </h1>
          <p className="mt-3 text-base text-slate-600">
            Because {appName} is a modern web application, there is no risky APK
            sideloading or manual desktop installer to maintain. Install it as a
            Progressive Web App directly from Chrome, Edge, or Safari.
          </p>
        </div>

        <PwaInstallPrompt
          appName={appName}
          billingAppUrl={billingAppUrl}
          sourcePage="/download"
          currentVersion={
            versions.find((v) => v.is_current)?.version ??
            versions[0]?.version ??
            "1.0.0"
          }
        />

        {versions.length > 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900">
              Latest Releases
            </h2>
            <div className="mt-4 space-y-5 divide-y divide-slate-100">
              {versions.map((ver) => (
                <div key={ver.id} className="pt-4 first:pt-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      v{ver.version}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-600">
                      {ver.channel}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {ver.release_notes}
                  </p>
                  {ver.changelog.length > 0 ? (
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                      {ver.changelog.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Don&apos;t have an account yet?
            </h2>
            <p className="text-sm text-slate-600">
              Register first to create your organization and primary outlet
              before signing into the billing app with the same credentials.
            </p>
          </div>
          <Link
            href="/signup"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <span>Create Account</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
