import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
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
import { WhatsAppButton } from "@/components/WhatsAppButton";
import { getAppConfig } from "@/lib/config";
import { getActivePlans } from "@/lib/plans";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: Zap,
    title: "3-second counter checkout",
    description:
      "Ring up items by touch, barcode, or quick code so queues move smoothly even during peak rush hours.",
  },
  {
    icon: Receipt,
    title: "GST & thermal-printer ready",
    description:
      "Generate clean GST-compliant invoices, 58mm/80mm thermal receipts, and instant WhatsApp bills.",
  },
  {
    icon: Store,
    title: "Multi-outlet foundation",
    description:
      "Start with your primary counter today and expand to new outlets under the same organization when you grow.",
  },
  {
    icon: Smartphone,
    title: "Mobile-first owner dashboard",
    description:
      "Check trial status, outlet details, and store operations cleanly from your phone, tablet, or desktop.",
  },
  {
    icon: BarChart3,
    title: "Clear daily closing totals",
    description:
      "Built for crisp cash, UPI, and card reconciliation so end-of-day tallying takes minutes instead of hours.",
  },
  {
    icon: Lock,
    title: "Isolated tenant security",
    description:
      "Database-enforced Row-Level Security ensures every organization can only ever read and manage its own data.",
  },
];

const FAQS = [
  {
    question: "What is included in the 2-month free trial?",
    answer:
      "Every new organization automatically receives a 60-day free trial with your first outlet pre-configured. No credit card or payment setup is required to start.",
  },
  {
    question: "How quickly can I set up my first outlet?",
    answer:
      "Under two minutes. Sign up with your email and password, verify the 6-digit OTP sent to your inbox, and your organization, primary outlet, and 60-day trial are ready immediately.",
  },
  {
    question: "Can I switch between monthly, quarterly, and annual billing later?",
    answer:
      "Yes. During the foundation preview, pricing plans are placeholders for evaluation, and you will be able to select or change your billing cycle before your trial ends.",
  },
  {
    question: "Where is my business data hosted?",
    answer:
      "Our database is hosted in AWS Mumbai (ap-south-1) for low-latency access across India, with strict Row-Level Security isolating every organization.",
  },
  {
    question: "How do I get help setting up hardware or onboarding staff?",
    answer:
      "Tap the WhatsApp button anywhere on the site to chat directly with our onboarding team for printer, barcode scanner, or setup guidance.",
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
        <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/70 via-white to-white pt-12 pb-16 sm:pt-20 sm:pb-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3.5 py-1 text-xs font-semibold text-emerald-800 shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>60-day free trial · No credit card needed</span>
              </div>

              <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1]">
                Billing software built to keep every counter moving
              </h1>

              <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                {tagline} Get {appName} running for your shop in minutes with
                organization-isolated cloud storage and fast mobile controls.
              </p>

              <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <Link
                  href="/signup"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 sm:text-base"
                >
                  <span>Start 2-month free trial</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <WhatsAppButton
                  label="Chat on WhatsApp"
                  message={`Hi! I'd like a quick walkthrough of ${appName}'s 2-month free trial.`}
                />
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                  2 months completely free
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                  Instant outlet setup
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600"
                    aria-hidden="true"
                  />
                  Hosted in Mumbai (ap-south-1)
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          className="scroll-mt-20 border-t border-slate-200/80 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
                Built for everyday billing
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Everything your outlet needs, nothing that slows you down
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Designed mobile-first so owners and counter staff can operate
                smoothly on any screen size.
              </p>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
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
          </div>
        </section>

        {/* Pricing (driven by Supabase `plans` table) */}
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
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="border-t border-slate-200/80 bg-slate-900 py-14 text-white sm:py-16">
          <div className="mx-auto flex max-w-4xl flex-col items-center px-4 text-center sm:px-6">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Ready to try {appName} at your counter?
            </h2>
            <p className="mt-3 max-w-xl text-sm text-slate-300 sm:text-base">
              Create your organization and first outlet in under two minutes.
              Enjoy a full 60-day trial with zero upfront commitment.
            </p>
            <div className="mt-7 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
              <Link
                href="/signup"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                <span>Start 2-month free trial</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <WhatsAppButton
                label="Talk to us on WhatsApp"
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
