import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  CloudCog,
  KeyRound,
  Receipt,
  ShieldCheck,
  Smartphone,
  Store,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getAppConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Features",
};

const CAPABILITIES = [
  {
    icon: Receipt,
    category: "Restaurant Billing",
    title: "Fast counter checkout & GST invoices",
    points: [
      "Touch-optimized menu and category layouts for rapid order entry",
      "Automatic CGST, SGST, and IGST tax breakdowns",
      "Thermal printer & WhatsApp digital receipt workflows",
    ],
  },
  {
    icon: Boxes,
    category: "Inventory",
    title: "Ingredient & stock discipline",
    points: [
      "Outlet-level stock tracking and low-stock threshold alerts",
      "Append-only adjustment audit history to prevent shrinkage",
      "Designed for multi-device consistency across counters",
    ],
  },
  {
    icon: BarChart3,
    category: "Sales Analytics",
    title: "Real-time daily closing & tax reports",
    points: [
      "Cash, UPI, and card tender reconciliation summaries",
      "Outlet-by-outlet revenue visibility for owners",
      "Permanent export access to historical records",
    ],
  },
  {
    icon: Store,
    category: "Outlet Management",
    title: "Multi-branch governance from one login",
    points: [
      "Organization → Outlets → Users → Devices hierarchy",
      "Role-based access for owners, managers, cashiers, and staff",
      "Configurable per-plan outlet and active device limits",
    ],
  },
  {
    icon: KeyRound,
    category: "Licensing & Security",
    title: "Ed25519 device licensing & Postgres RLS",
    points: [
      "Database-enforced Row-Level Security isolating every restaurant",
      "Asymmetrically signed device entitlements with offline grace periods",
      "Instant device revocation from the owner dashboard",
    ],
  },
  {
    icon: CloudCog,
    category: "Distribution & Offline Roadmap",
    title: "Installable PWA + staged local-first sync",
    points: [
      "Install directly on Android, iOS, Windows, and macOS as a PWA",
      "Zero manual installers or APK sideloading",
      "Controlled roadmap for IndexedDB local persistence & outbox sync",
    ],
  },
];

export default function FeaturesPage() {
  const { appName } = getAppConfig();

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="flex-1">
        <section className="bg-slate-50/70 py-14 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
                Platform Capabilities
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
                Built for real restaurant counters and multi-outlet growth
              </h1>
              <p className="mt-4 text-base text-slate-600 sm:text-lg">
                {appName} combines fast billing, centralized subscription &
                device management, and bank-grade tenant isolation in one
                unified platform.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/signup"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <span>Start 60-Day Free Trial</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <WhatsAppButton label="Contact on WhatsApp" />
              </div>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((cap) => {
                const Icon = cap.icon;
                return (
                  <article
                    key={cap.title}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-semibold tracking-wide text-emerald-700 uppercase">
                        {cap.category}
                      </span>
                    </div>
                    <h2 className="mt-4 text-lg font-bold text-slate-900">
                      {cap.title}
                    </h2>
                    <ul className="mt-3 space-y-2 text-sm text-slate-600">
                      {cap.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2">
                          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-14">
          <div className="mx-auto flex max-w-4xl flex-col items-center px-4 text-center sm:px-6">
            <Smartphone className="h-8 w-8 text-emerald-600" />
            <h2 className="mt-3 text-2xl font-bold text-slate-900">
              Ready to install on your counter device?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              See how the Progressive Web App installs across Android, iPad,
              Windows, and macOS.
            </p>
            <Link
              href="/download"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <span>View PWA Install Guide</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
