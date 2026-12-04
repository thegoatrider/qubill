"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Clock, Download, Search, XCircle } from "lucide-react";
import { buildCsv, type AdminPaymentRecord } from "@/lib/admin-reports";
import { formatPaise } from "@/lib/gst";
import { triggerCsvDownload } from "./AdminReportsView";

interface AdminPaymentsViewProps {
  payments: AdminPaymentRecord[];
}

type PaymentFilter = "all" | "captured" | "created" | "failed" | "refunded";

export function AdminPaymentsView({ payments }: AdminPaymentsViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<PaymentFilter>("all");

  const stats = useMemo(() => {
    const captured = payments.filter((p) => p.status === "captured");
    const uniquePaidOrgs = new Set(captured.map((p) => p.organizationId)).size;
    const totalRevenuePaise = captured.reduce((s, p) => s + p.amountPaise, 0);
    const totalGstPaise = captured.reduce((s, p) => s + p.taxPaise, 0);
    const pendingCount = payments.filter(
      (p) => p.status === "created" || p.status === "authorized"
    ).length;
    const failedCount = payments.filter(
      (p) => p.status === "failed" || p.status === "refunded"
    ).length;
    return {
      capturedCount: captured.length,
      uniquePaidOrgs,
      totalRevenuePaise,
      totalGstPaise,
      pendingCount,
      failedCount,
    };
  }, [payments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter !== "all") {
        if (statusFilter === "created") {
          if (p.status !== "created" && p.status !== "authorized") return false;
        } else if (p.status !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.organizationName.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.customerEmail.toLowerCase().includes(q) ||
        p.orderId.toLowerCase().includes(q) ||
        p.paymentId.toLowerCase().includes(q) ||
        p.invoiceNumber.toLowerCase().includes(q) ||
        p.planSlug.toLowerCase().includes(q)
      );
    });
  }, [payments, search, statusFilter]);

  function handleExportCsv() {
    const csv = buildCsv(
      [
        "Date",
        "Restaurant",
        "Customer",
        "Email",
        "Phone",
        "Plan",
        "Billing Cycle",
        "Subtotal (INR)",
        "GST (INR)",
        "Total (INR)",
        "Status",
        "Provider",
        "Order ID",
        "Payment ID",
        "Invoice Number",
      ],
      filtered.map((p) => [
        p.paidAt || p.createdAt,
        p.organizationName,
        p.customerName,
        p.customerEmail,
        p.customerPhone,
        p.planSlug,
        p.billingCycle,
        (p.subtotalPaise / 100).toFixed(2),
        (p.taxPaise / 100).toFixed(2),
        (p.amountPaise / 100).toFixed(2),
        p.status,
        p.provider,
        p.orderId,
        p.paymentId,
        p.invoiceNumber,
      ])
    );
    triggerCsvDownload("qubill-payments-ledger.csv", csv);
  }

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Total Collected</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {formatPaise(stats.totalRevenuePaise)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Includes {formatPaise(stats.totalGstPaise)} GST
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Paying Customers</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {stats.uniquePaidOrgs}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {stats.capturedCount} successful transactions
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Pending Orders</p>
          <p className="mt-1 text-xl font-bold text-amber-700">
            {stats.pendingCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Initiated checkout sessions
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">Failed / Refunded</p>
          <p className="mt-1 text-xl font-bold text-red-700">
            {stats.failedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Requires follow-up or settled refund
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-72 max-w-full">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search restaurant, email, order or invoice..."
              className="block min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "captured", label: "Paid" },
                { id: "created", label: "Pending" },
                { id: "failed", label: "Failed" },
                { id: "refunded", label: "Refunded" },
              ] as { id: PaymentFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${
                  statusFilter === opt.id
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export CSV ({filtered.length})</span>
        </button>
      </div>

      {/* Payments Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs overflow-x-auto">
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No payment records match your filters.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2.5 pr-3">Customer / Restaurant</th>
                <th className="py-2.5 pr-3">Plan &amp; Cycle</th>
                <th className="py-2.5 pr-3 text-right">Subtotal</th>
                <th className="py-2.5 pr-3 text-right">GST</th>
                <th className="py-2.5 pr-3 text-right">Total</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 pr-3">Order / Invoice</th>
                <th className="py-2.5">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-slate-900">
                      {p.organizationName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {p.customerName} · {p.customerEmail}
                    </p>
                  </td>
                  <td className="py-3 pr-3 capitalize">
                    <span className="font-semibold text-slate-800">
                      {p.planSlug}
                    </span>
                    <p className="text-[11px] text-slate-500">
                      {p.billingCycle} · {p.provider}
                    </p>
                  </td>
                  <td className="py-3 pr-3 text-right font-mono text-slate-700">
                    {formatPaise(p.subtotalPaise, p.currency)}
                  </td>
                  <td className="py-3 pr-3 text-right font-mono text-slate-500">
                    {formatPaise(p.taxPaise, p.currency)}
                  </td>
                  <td className="py-3 pr-3 text-right font-mono font-bold text-slate-900">
                    {formatPaise(p.amountPaise, p.currency)}
                  </td>
                  <td className="py-3 pr-3">
                    <PaymentStatusBadge status={p.status} />
                    {p.failureReason ? (
                      <p className="mt-0.5 max-w-[160px] truncate text-[10px] text-red-600">
                        {p.failureReason}
                      </p>
                    ) : null}
                  </td>
                  <td className="py-3 pr-3 font-mono text-[11px] text-slate-600">
                    <p>{p.orderId}</p>
                    {p.invoiceNumber !== "—" ? (
                      <p className="text-emerald-700">{p.invoiceNumber}</p>
                    ) : null}
                  </td>
                  <td className="py-3 whitespace-nowrap text-slate-500">
                    {new Date(p.paidAt || p.createdAt).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function PaymentStatusBadge({ status }: { status: AdminPaymentRecord["status"] }) {
  if (status === "captured") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
        <CheckCircle2 className="h-3 w-3" />
        <span>Paid</span>
      </span>
    );
  }
  if (status === "failed" || status === "refunded") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-red-700">
        <XCircle className="h-3 w-3" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold capitalize text-amber-700">
      <Clock className="h-3 w-3" />
      <span>{status}</span>
    </span>
  );
}
