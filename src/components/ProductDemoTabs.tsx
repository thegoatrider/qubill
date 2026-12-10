"use client";

import { useState } from "react";
import { BarChart3, Boxes, CheckCircle2, Receipt, Store } from "lucide-react";

const TABS = [
  {
    id: "billing",
    label: "Restaurant Billing",
    icon: Receipt,
    headline: "KOT, dine-in, takeaway, and GST bills in seconds",
    summary:
      "Built for busy rush hours. Print 58mm/80mm thermal receipts, split payments across Cash/UPI/Card, and share digital receipts cleanly.",
    points: [
      "Touch-first menu grid for tablets and desktop counters",
      "Automatic CGST / SGST / IGST line-item tax calculation",
      "Zero duplicate invoice numbers across counters",
    ],
  },
  {
    id: "inventory",
    label: "Inventory Control",
    icon: Boxes,
    headline: "Keep kitchen stock aligned with every sale",
    summary:
      "Track high-velocity ingredients and packaged beverages with real-time low-stock alerts so bestsellers never run out mid-service.",
    points: [
      "Item-level stock tracking per outlet",
      "Append-only stock adjustment audit trail",
      "Daily variance visibility for managers",
    ],
  },
  {
    id: "analytics",
    label: "Sales Analytics",
    icon: BarChart3,
    headline: "Instant end-of-day closing without spreadsheets",
    summary:
      "Review net sales, tax collected, payment-mode splits, and top-selling menu categories across any date range.",
    points: [
      "Cash, UPI, and Card reconciliation totals",
      "GST-ready tax summaries ready for your CA",
      "Permanent historical export — never locked behind paywalls",
    ],
  },
  {
    id: "outlets",
    label: "Outlet Management",
    icon: Store,
    headline: "One owner account across every branch and device",
    summary:
      "Add new restaurant outlets, enforce role-based access, and activate or revoke counter devices centrally from your dashboard.",
    points: [
      "Private data isolation for every restaurant & branch",
      "Per-outlet GSTIN, address, and counter assignments",
      "Role-based staff access managed inside Qubilling",
    ],
  },
] as const;

export function ProductDemoTabs() {
  const [activeId, setActiveId] = useState<(typeof TABS)[number]["id"]>("billing");
  const current = TABS.find((t) => t.id === activeId) ?? TABS[0];
  const Icon = current.icon;

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-50/80 p-3 sm:p-4">
        {TABS.map((tab) => {
          const TabIcon = tab.icon;
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveId(tab.id)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900"
              }`}
            >
              <TabIcon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-7">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {current.headline}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
            {current.summary}
          </p>
          <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
            {current.points.map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-slate-100">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 text-xs text-slate-400">
              <span className="font-mono">Qubill POS · Web &amp; Android</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-semibold text-emerald-300">
                Quick Start
              </span>
            </div>
            <div className="mt-4 space-y-3 text-xs">
              <div className="rounded-xl bg-slate-800/80 p-3">
                <p className="text-slate-400">Step 1 · Create Account</p>
                <p className="mt-1 font-medium text-white">
                  Sign up on this website with your restaurant email &amp;
                  password
                </p>
              </div>
              <div className="rounded-xl bg-slate-800/80 p-3">
                <p className="text-slate-400">Step 2 · Pay via WhatsApp</p>
                <p className="mt-1 font-medium text-white">
                  Choose a plan and message us on WhatsApp to complete payment
                  and activate your account
                </p>
              </div>
              <div className="rounded-xl bg-slate-800/80 p-3">
                <p className="text-slate-400">Step 3 · Start Billing</p>
                <p className="mt-1 font-medium text-white">
                  Open Qubilling POS or install the Android APK and sign in with
                  your email
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
