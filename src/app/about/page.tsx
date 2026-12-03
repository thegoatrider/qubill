import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, Lock, Server } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getAppConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "About",
};

export default function AboutPage() {
  const { appName, companyName } = getAppConfig();

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
          About {appName}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          One billing platform, one identity, built for thousands of independent
          restaurants
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600">
          {companyName} builds modern, dependable restaurant billing technology
          designed for Indian hospitality operators — from neighborhood cafes
          and cloud kitchens to multi-outlet dining brands.
        </p>

        <div className="mt-10 grid gap-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 p-5">
            <Building2 className="h-5 w-5 text-emerald-600" />
            <h2 className="mt-3 text-sm font-bold text-slate-900">
              Built for operators
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Every screen is optimized for fast taps at the counter and quick
              checks from an owner&apos;s phone.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 p-5">
            <Lock className="h-5 w-5 text-emerald-600" />
            <h2 className="mt-3 text-sm font-bold text-slate-900">
              Privacy & isolation first
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Each organization is isolated at the Postgres Row-Level Security
              layer and always retains export rights to its historical records.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 p-5">
            <Server className="h-5 w-5 text-emerald-600" />
            <h2 className="mt-3 text-sm font-bold text-slate-900">
              Low-latency India hosting
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              Hosted in Mumbai (`ap-south-1` / `bom1`) for snappy page loads and
              instant sync across outlets.
            </p>
          </div>
        </div>

        <div className="mt-10">
          <Link
            href="/signup"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <span>Start 60-Day Free Trial</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
