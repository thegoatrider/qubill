import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, HelpCircle } from "lucide-react";
import { SupportManager } from "@/components/dashboard/SupportManager";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getAppConfig } from "@/lib/config";
import { loadDashboardContext } from "@/lib/dashboard-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Support & Help",
};

export default async function SupportPage() {
  const { appName, supportEmail } = getAppConfig();
  const ctx = await loadDashboardContext();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
            Help Center
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Support & Documentation
          </h1>
        </div>
        <WhatsAppButton
          label="Chat on WhatsApp"
          message={`Hi! I need support for ${ctx.organization?.name ?? "my restaurant"} on ${appName}.`}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/faq"
          className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300"
        >
          <HelpCircle className="mt-0.5 h-5 w-5 text-emerald-600" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Frequently Asked Questions
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Billing cycles, GST invoicing, Cashfree renewals, and device
              limits.
            </p>
          </div>
        </Link>

        <Link
          href="/dashboard/software"
          className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-slate-300"
        >
          <BookOpen className="mt-0.5 h-5 w-5 text-emerald-600" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              PWA Installation & Onboarding Guide
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Install on Android, iPad, Windows, or macOS · Email:{" "}
              {supportEmail}
            </p>
          </div>
        </Link>
      </div>

      <SupportManager
        organizationId={ctx.organization?.id ?? null}
        defaultName={ctx.profile?.full_name ?? ""}
        defaultEmail={ctx.userEmail}
        defaultPhone={ctx.profile?.phone ?? ""}
        tickets={ctx.tickets}
      />
    </div>
  );
}
