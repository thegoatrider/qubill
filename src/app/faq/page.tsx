import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { WhatsAppButton } from "@/components/WhatsAppButton";

export const metadata: Metadata = {
  title: "FAQ",
};

const FAQ_GROUPS = [
  {
    title: "60-Day Free Trial & Onboarding",
    items: [
      {
        q: "Do I need a credit card to start the 60-day trial?",
        a: "No. Sign up with your email, phone, and restaurant name, verify your email, and your 60-day trial activates automatically with zero payment details required.",
      },
      {
        q: "What is created automatically when I register?",
        a: "Your owner profile, restaurant organization, primary outlet (OUT-001), 60-day trialing subscription, and trial software license entitlement are all provisioned atomically.",
      },
    ],
  },
  {
    title: "Shared Login & Billing App PWA",
    items: [
      {
        q: "How do I log into the restaurant billing app?",
        a: "Open the billing web app and sign in with the exact same email and password you created on this website. Both apps share one Supabase Auth identity.",
      },
      {
        q: "Why PWA instead of an APK download?",
        a: "An installable Progressive Web App runs cleanly on Android tablets, iPads, Windows, and macOS counters with instant security updates and zero sideloading friction.",
      },
    ],
  },
  {
    title: "Pricing, Razorpay & GST",
    items: [
      {
        q: "Which billing cycles are supported?",
        a: "Monthly, Quarterly (save 10%), and Annual (save 20%) billing cycles are supported directly from your Owner Dashboard via Razorpay.",
      },
      {
        q: "Do I get GST invoices for my subscription?",
        a: "Yes. Every server-verified payment automatically generates a GST tax invoice (CGST+SGST for intra-state or IGST for inter-state) stored in your Subscription tab.",
      },
    ],
  },
  {
    title: "Security, Devices & Data Ownership",
    items: [
      {
        q: "Can another restaurant ever view my data?",
        a: "No. Every customer table is protected by Postgres Row-Level Security bound to verified organization membership, backed by automated negative isolation tests.",
      },
      {
        q: "What happens to my data if I cancel or my trial expires?",
        a: "You are never locked out of exporting your historical billing records and invoices. Device licenses explicitly preserve data export permissions at all times.",
      },
    ],
  },
];

export default function FaqPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-14 sm:px-6 sm:py-20">
        <p className="text-sm font-semibold tracking-wide text-emerald-700 uppercase">
          Help Center
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Frequently Asked Questions
        </h1>

        <div className="mt-10 space-y-10">
          {FAQ_GROUPS.map((group) => (
            <section key={group.title}>
              <h2 className="text-base font-bold text-slate-900">
                {group.title}
              </h2>
              <div className="mt-3 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
                {group.items.map((item) => (
                  <details key={item.q} className="group p-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-slate-900">
                      <span>{item.q}</span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
                    </summary>
                    <p className="mt-3 text-sm leading-relaxed text-slate-600">
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-6">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Still have a question?
            </p>
            <p className="text-xs text-slate-600">
              Chat directly on WhatsApp or send a message via our contact form.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <WhatsAppButton label="Contact on WhatsApp" />
            <Link
              href="/contact"
              className="inline-flex min-h-12 items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
            >
              Contact form
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
