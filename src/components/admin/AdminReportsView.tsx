"use client";

import { useMemo, useState } from "react";
import {
  BarChart3,
  CreditCard,
  Download,
  ExternalLink,
  IndianRupee,
  Loader2,
  Printer,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  buildCsv,
  computeOverallReport,
  type AdminDataset,
  type AdminPaymentRecord,
  type AdminSignupRecord,
  type DateRangeKey,
  type TrendBucket,
} from "@/lib/admin-reports";
import { formatPaise } from "@/lib/gst";

interface AdminReportsViewProps {
  dataset: AdminDataset;
  signups: AdminSignupRecord[];
  paymentRecords: AdminPaymentRecord[];
  billingAppUrl: string;
  adminEmail: string;
  demoOrgName: string | null;
  demoEntitlementActive: boolean;
  busyDemoAction: boolean;
  onEnsureDemoEngine: () => void;
}

const RANGE_OPTIONS: { id: DateRangeKey; label: string }[] = [
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "90d", label: "Last 90 Days" },
  { id: "all", label: "All Time" },
];

export function triggerCsvDownload(filename: string, csvContent: string) {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AdminReportsView({
  dataset,
  signups,
  paymentRecords,
  billingAppUrl,
  adminEmail,
  demoOrgName,
  demoEntitlementActive,
  busyDemoAction,
  onEnsureDemoEngine,
}: AdminReportsViewProps) {
  const [range, setRange] = useState<DateRangeKey>("30d");

  const report = useMemo(
    () => computeOverallReport(dataset, range),
    [dataset, range]
  );

  function handleExportSummaryCsv() {
    const k = report.kpis;
    const csv = buildCsv(
      ["Metric", "Value", "Date Range"],
      [
        ["Total Signups", k.totalSignups, range],
        ["New Organizations", k.totalOrganizations, range],
        ["Paid Customers (Unique Orgs)", k.paidCustomers, range],
        ["Currently Active Paid Subscribers", k.activeSubscribers, "current"],
        ["Currently Trialing Customers", k.trialingCustomers, "current"],
        ["Complimentary / Demo Workspaces", k.complimentaryCustomers, "current"],
        ["Total Revenue Collected (INR)", (k.totalRevenuePaise / 100).toFixed(2), range],
        ["Net Revenue ex-GST (INR)", (k.subtotalRevenuePaise / 100).toFixed(2), range],
        ["GST Collected (INR)", (k.gstCollectedPaise / 100).toFixed(2), range],
        ["Estimated MRR (INR)", (k.estimatedMrrPaise / 100).toFixed(2), "current"],
        ["Software Download / Install Events", k.totalDownloadEvents, range],
        ["Unique Software Downloaders", k.uniqueDownloaders, range],
        ["Active Counter POS Devices", k.activeDevicesCount, "current"],
        ["Signup to Download Rate (%)", k.signupToDownloadRatePercent, range],
        ["Signup to Paid Conversion (%)", k.trialToPaidRatePercent, range],
      ]
    );
    triggerCsvDownload(`qubill-overall-report-${range}.csv`, csv);
  }

  function handleExportAllSignupsCsv() {
    const csv = buildCsv(
      [
        "Full Name",
        "Email",
        "Phone",
        "Restaurant",
        "City",
        "Signed Up At",
        "Plan",
        "Subscription Status",
        "Has Paid",
        "Total Paid (INR)",
        "Has Downloaded Software",
        "Download Events",
        "Active Devices",
      ],
      signups.map((s) => [
        s.fullName,
        s.email,
        s.phone,
        s.organizationName,
        s.city,
        s.signedUpAt,
        s.planSlug,
        s.subscriptionStatus,
        s.hasPaid ? "Yes" : "No",
        (s.totalPaidPaise / 100).toFixed(2),
        s.hasDownloaded ? "Yes" : "No",
        s.downloadCount,
        s.activeDevicesCount,
      ])
    );
    triggerCsvDownload(`qubill-signups-${range}.csv`, csv);
  }

  function handleExportPaymentsCsv() {
    const csv = buildCsv(
      [
        "Date",
        "Restaurant",
        "Customer",
        "Email",
        "Plan",
        "Billing Cycle",
        "Subtotal (INR)",
        "GST (INR)",
        "Total (INR)",
        "Status",
        "Order ID",
        "Payment ID",
        "Invoice #",
      ],
      paymentRecords.map((p) => [
        p.paidAt || p.createdAt,
        p.organizationName,
        p.customerName,
        p.customerEmail,
        p.planSlug,
        p.billingCycle,
        (p.subtotalPaise / 100).toFixed(2),
        (p.taxPaise / 100).toFixed(2),
        (p.amountPaise / 100).toFixed(2),
        p.status,
        p.orderId,
        p.paymentId,
        p.invoiceNumber,
      ])
    );
    triggerCsvDownload(`qubill-payments-${range}.csv`, csv);
  }

  return (
    <div className="space-y-6">
      {/* Demo Engine Shared Credentials Banner */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 p-5 text-white shadow-xs print:hidden">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Qubilling Demo Engine · Shared Admin Credentials</span>
            </div>
            <h2 className="text-base font-bold text-white">
              {demoOrgName
                ? `${demoOrgName} (${demoEntitlementActive ? "Complimentary Demo Active" : "Needs Demo Entitlement"})`
                : "Qubilling Live Demo Engine"}
            </h2>
            <p className="text-xs text-slate-300">
              Sign into Qubilling using your exact admin email (
              <strong className="text-white">{adminEmail}</strong>) &amp;
              password for unlimited product demos without trial expiry.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyDemoAction}
              onClick={onEnsureDemoEngine}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
            >
              {busyDemoAction ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span>
                {demoEntitlementActive
                  ? "Refresh Demo Engine License"
                  : "Activate Demo Engine License"}
              </span>
            </button>

            <a
              href={billingAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              <span>Launch Qubilling Demo</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      {/* Date Range & Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
            <BarChart3 className="h-4 w-4 text-emerald-600" />
            <span>Report Window:</span>
          </span>
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`min-h-8 rounded-lg px-3 text-xs font-semibold transition ${
                range === opt.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleExportSummaryCsv}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Summary CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportAllSignupsCsv}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Signups CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPaymentsCsv}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Payments CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          title="Total Signups"
          value={String(report.kpis.totalSignups)}
          subtitle={`${report.kpis.totalOrganizations} restaurants · ${report.kpis.trialingCustomers} active trials`}
          icon={<Users className="h-4 w-4 text-emerald-700" />}
          accent="bg-emerald-50"
        />
        <KpiCard
          title="Revenue Collected"
          value={formatPaise(report.kpis.totalRevenuePaise)}
          subtitle={`Net ${formatPaise(report.kpis.subtotalRevenuePaise)} + GST ${formatPaise(report.kpis.gstCollectedPaise)}`}
          icon={<IndianRupee className="h-4 w-4 text-amber-700" />}
          accent="bg-amber-50"
        />
        <KpiCard
          title="Paid Customers"
          value={String(report.kpis.paidCustomers)}
          subtitle={`${report.kpis.trialToPaidRatePercent}% conversion · Est. MRR ${formatPaise(report.kpis.estimatedMrrPaise)}`}
          icon={<CreditCard className="h-4 w-4 text-indigo-700" />}
          accent="bg-indigo-50"
        />
        <KpiCard
          title="Software Downloads"
          value={String(report.kpis.uniqueDownloaders)}
          subtitle={`${report.kpis.totalDownloadEvents} events · ${report.kpis.activeDevicesCount} active POS devices (${report.kpis.signupToDownloadRatePercent}% adoption)`}
          icon={<Download className="h-4 w-4 text-sky-700" />}
          accent="bg-sky-50"
        />
      </div>

      {/* Conversion Funnel + Trend Charts */}
      <div className="grid gap-6 lg:grid-cols-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Customer Conversion Funnel
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              {RANGE_OPTIONS.find((r) => r.id === range)?.label}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            End-to-end journey from website signup to Qubilling install and paid
            subscription.
          </p>

          <div className="mt-5 space-y-4">
            {report.funnel.map((step, idx) => {
              const barColors = [
                "bg-slate-900",
                "bg-sky-600",
                "bg-indigo-600",
                "bg-emerald-600",
              ];
              return (
                <div key={step.stage} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      {idx + 1}. {step.stage}
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      {step.count}{" "}
                      <span className="font-sans font-normal text-slate-500">
                        ({step.percentOfSignups}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${barColors[idx] ?? "bg-emerald-600"}`}
                      style={{
                        width: `${Math.max(step.count > 0 ? 6 : 0, Math.min(100, step.percentOfSignups))}%`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center">
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="text-[11px] text-slate-500">Captured</p>
              <p className="mt-0.5 text-sm font-bold text-emerald-700">
                {report.kpis.capturedPaymentsCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="text-[11px] text-slate-500">Pending</p>
              <p className="mt-0.5 text-sm font-bold text-amber-700">
                {report.kpis.pendingPaymentsCount}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="text-[11px] text-slate-500">Failed / Ref.</p>
              <p className="mt-0.5 text-sm font-bold text-red-700">
                {report.kpis.failedPaymentsCount +
                  report.kpis.refundedPaymentsCount}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-3 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-900">
                Growth &amp; Revenue Trends
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              Signups, Downloads &amp; Revenue
            </span>
          </div>

          <MiniBarChart
            title="Signups Over Time"
            buckets={report.trend}
            getValue={(b) => b.signups}
            formatValue={(v) => `${v}`}
            barClass="bg-slate-800"
          />

          <MiniBarChart
            title="Revenue Collected Over Time"
            buckets={report.trend}
            getValue={(b) => b.revenuePaise}
            formatValue={(v) => formatPaise(v)}
            barClass="bg-emerald-600"
          />

          <MiniBarChart
            title="Software Downloads & Launches Over Time"
            buckets={report.trend}
            getValue={(b) => b.downloads}
            formatValue={(v) => `${v}`}
            barClass="bg-sky-600"
          />
        </section>
      </div>

      {/* Breakdown Grid: Plans, Subscription Status, Platforms, Cities */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Revenue & Subscriptions by Plan */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs overflow-x-auto">
          <h3 className="text-sm font-bold text-slate-900">
            Performance by Plan
          </h3>
          <table className="mt-3 w-full text-left text-xs">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3 text-right">Total Orgs</th>
                <th className="py-2 pr-3 text-right">Paid</th>
                <th className="py-2 pr-3 text-right">Trialing</th>
                <th className="py-2 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.planBreakdown.map((plan) => (
                <tr key={plan.slug}>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900 capitalize">
                    {plan.name}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-slate-700">
                    {plan.totalOrgs}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-emerald-700 font-semibold">
                    {plan.paidOrgs}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono text-amber-700">
                    {plan.trialingOrgs}
                  </td>
                  <td className="py-2.5 text-right font-mono font-semibold text-slate-900">
                    {formatPaise(plan.revenuePaise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Subscription Status + Platform + Top Cities */}
        <div className="grid gap-4 sm:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              Subscription Status
            </h3>
            {report.statusBreakdown.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No subscriptions yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {report.statusBreakdown.map((item) => (
                  <li key={item.status} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="capitalize text-slate-700">
                        {item.status.replace("_", " ")}
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {item.count} ({item.sharePercent}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-slate-800"
                        style={{ width: `${Math.min(100, item.sharePercent)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              Software Platforms
            </h3>
            {report.platformBreakdown.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No installs yet.</p>
            ) : (
              <ul className="mt-3 space-y-2.5 text-xs">
                {report.platformBreakdown.map((item) => (
                  <li key={item.platform} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="uppercase text-slate-700">
                        {item.platform}
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {item.count} ({item.sharePercent}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-sky-600"
                        style={{ width: `${Math.min(100, item.sharePercent)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              Top Cities
            </h3>
            {report.cityBreakdown.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No outlets yet.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs">
                {report.cityBreakdown.slice(0, 6).map((item) => (
                  <li
                    key={item.city}
                    className="flex items-center justify-between border-b border-slate-50 pb-1.5 last:border-0"
                  >
                    <span className="truncate pr-2 text-slate-700">
                      {item.city}
                    </span>
                    <span className="shrink-0 font-mono text-slate-900">
                      {item.outletsCount}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  subtitle,
  icon,
  accent,
}: {
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
          {title}
        </p>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${accent}`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
    </div>
  );
}

function MiniBarChart({
  title,
  buckets,
  getValue,
  formatValue,
  barClass,
}: {
  title: string;
  buckets: TrendBucket[];
  getValue: (b: TrendBucket) => number;
  formatValue: (v: number) => string;
  barClass: string;
}) {
  const values = buckets.map(getValue);
  const maxVal = Math.max(1, ...values);
  const total = values.reduce((sum, v) => sum + v, 0);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700">{title}</span>
        <span className="font-mono font-semibold text-slate-900">
          Total: {formatValue(total)}
        </span>
      </div>
      <div className="flex h-20 items-end gap-1 rounded-xl border border-slate-100 bg-slate-50/70 px-2 pt-3 pb-1.5">
        {buckets.map((bucket) => {
          const val = getValue(bucket);
          const heightPct = val > 0 ? Math.max(10, Math.round((val / maxVal) * 100)) : 3;
          return (
            <div
              key={bucket.key}
              title={`${bucket.label}: ${formatValue(val)}`}
              className="group relative flex h-full flex-1 flex-col items-center justify-end"
            >
              <div
                className={`w-full max-w-[28px] rounded-t-sm transition-all ${
                  val > 0 ? barClass : "bg-slate-200"
                }`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
          );
        })}
      </div>
      {buckets.length > 0 ? (
        <div className="flex items-center justify-between text-[10px] text-slate-400">
          <span>{buckets[0].label}</span>
          {buckets.length > 2 ? (
            <span>{buckets[Math.floor(buckets.length / 2)].label}</span>
          ) : null}
          <span>{buckets[buckets.length - 1].label}</span>
        </div>
      ) : null}
    </div>
  );
}
