import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChevronDown,
  Lock,
  Receipt,
  Smartphone,
  Store,
  Zap,
} from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { PricingSection } from "@/components/PricingSection";
import { ProductDemoTabs } from "@/components/ProductDemoTabs";
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getAppConfig } from "@/lib/config";
import { getActivePlans } from "@/lib/plans";

export const dynamic = "force-dynamic";

const MAIN_FEATURES = [
  {
    icon: Zap,
    title: "Fast restaurant billing",
    description:
      "Ring up dine-in, takeaway, and quick-service orders in seconds with clean GST and thermal receipt formatting.",
  },
  {
    icon: Boxes,
    title: "Kitchen & store inventory",
    description:
      "Keep ingredient levels, packaged drinks, and low-stock alerts synchronized across every counter.",
  },
  {
    icon: BarChart3,
    title: "Clear sales analytics",
    description:
      "Review daily net revenue, Cash/UPI/Card splits, and GST-ready tax summaries without manual Excel reconciliation.",
  },
  {
    icon: Store,
    title: "Multi-outlet management",
    description:
      "Run one café or twenty restaurant branches under one owner account with configurable outlet and device limits.",
  },
  {
    icon: Smartphone,
    title: "Installable PWA on any device",
    description:
      "Install directly onto Android tablets, iPads, Windows, or macOS counters — always up to date with zero APK sideloading.",
  },
  {
    icon: Lock,
    title: "Database-enforced tenant isolation",
    description:
      "Postgres Row-Level Security and signed Ed25519 device licenses keep every restaurant's records strictly private.",
  },
];

const FAQS = [
  {
    question: "What is included in the 60-day free trial?",
    answer:
      "Every newly registered restaurant receives a full 60-day free trial with your organization, primary outlet, and trial license activated automatically. No credit card or Razorpay mandate is required upfront.",
  },
  {
    question: "Do I need a separate login for the billing app?",
    answer:
      "No. Both this owner portal and the restaurant billing web app share a single Supabase Auth identity. Register once and log in everywhere with the exact same email and password.",
  },
  {
    question: "How do I install the billing software on my counter devices?",
    answer:
      "Our billing software is distributed as an installable Progressive Web App (PWA). Open it from Chrome, Edge, or Safari and tap Install / Add to Home Screen — no custom APK or installer files required.",
  },
  {
    question: "What happens if my trial or subscription expires?",
    answer:
      "You get a configurable grace period to renew without disrupting counter operations, and we never lock you out of exporting your historical invoices and GST reports.",
  },
  {
    question: "How does Razorpay billing and GST invoicing work?",
    answer:
      "Choose monthly, quarterly, or annual plans right inside your Owner Dashboard. Every payment is verified server-side via Razorpay HMAC signatures and generates a GST-compliant invoice automatically.",
  },
];

export default async function LandingPage() {
  const { appName, tagline } = getAppConfig();
  const { plans } = await getActivePlans();

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/70 via-white to-white pt-14 pb-16 sm:pt-20 sm:pb-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3.5 py-1 text-xs font-semibold text-emerald-800 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>60-Day Free Trial · Unified Cloud POS · Hosted in India</span>
              </div>

              <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.08]">
                Commercial restaurant billing built to scale from 1 counter to
                100 outlets
              </h1>

              <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                {tagline} Register once on {appName}, activate your 60-day
                trial, and open the installable PWA on any counter device.
              </p>

              <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/signup"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 sm:text-base"
                >
                  <span>Start 60-Day Free Trial</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <WhatsAppButton
                  label="Contact on WhatsApp"
                  message={`Hi! I'd like a walkthrough of ${appName} and the 60-day free trial for my restaurant.`}
                />
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  60 days free, no card required
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Installable PWA on Android, iOS & Desktop
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Strict multi-tenant Row-Level Security
                </span>
              </div>
            </div>

            {/* Interactive Product Walkthrough */}
            <div className="mt-14">
              <ProductDemoTabs />
            </div>
          </div>
        </section>

        {/* Main Features */}
        <section
          id="features"
          className="scroll-mt-20 border-t border-slate-200/80 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
                Complete Restaurant Platform
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Restaurant billing, inventory, analytics & outlet control in one
                system
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Engineered for speed at the counter and full visibility for
                owners on mobile.
              </p>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {MAIN_FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs transition hover:border-slate-300"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {feature.description}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="mt-10 text-center">
              <Link
                href="/features"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
              >
                <span>Explore all platform capabilities</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <PricingSection plans={plans} />

        {/* FAQ */}
        <section
          id="faq"
          className="scroll-mt-20 border-t border-slate-200/80 bg-white py-16 sm:py-20"
        >
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <div className="text-center">
              <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
                Questions & answers
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Frequently asked questions
              </h2>
            </div>

            <div className="mt-10 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {FAQS.map((item) => (
                <details key={item.question} className="group p-5 sm:p-6">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 sm:text-base">
                    <span>{item.question}</span>
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>

            <div className="mt-6 text-center">
              <Link
                href="/faq"
                className="text-sm font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Read all FAQs →
              </Link>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-slate-200/80 bg-slate-900 py-16 text-white">
          <div className="mx-auto flex max-w-4xl flex-col items-center px-4 text-center sm:px-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
              <Receipt className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              Launch {appName} in your restaurant today
            </h2>
            <p className="mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
              Create your organization, configure your first outlet, and run
              free for 60 full days — no credit card required.
            </p>
            <div className="mt-7 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
              <Link
                href="/signup"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                <span>Start 60-Day Free Trial</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <WhatsAppButton
                label="Contact on WhatsApp"
                className="border-white/15 bg-white/10 text-white hover:border-white/25 hover:bg-white/15 [&_svg]:text-emerald-300"
              />
            </div>
          </div>
        </section>
      </main>

      <Footer />
      <WhatsAppButton variant="floating" label="WhatsApp" />
    </div>
  );
}
