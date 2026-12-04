import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { PrintInvoiceButton } from "@/components/dashboard/PrintInvoiceButton";
import { getAppConfig } from "@/lib/config";
import {
  formatPaise,
  getIndianStateName,
  paiseToIndianWords,
} from "@/lib/gst";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "GST Tax Invoice",
};

interface InvoiceLineItem {
  description?: string;
  subtotal_paise?: number;
  tax_paise?: number;
  total_paise?: number;
}

interface InvoicePageProps {
  params: Promise<{ id: string }>;
}

export default async function TaxInvoicePage({ params }: InvoicePageProps) {
  const { id } = await params;
  const { appName, companyName, sellerGstin, sellerStateCode, supportEmail } =
    getAppConfig();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Strictly RLS-scoped: only org members (or platform admins) can read this invoice
  const { data: invoice } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!invoice) {
    notFound();
  }

  const [{ data: org }, { data: payment }] = await Promise.all([
    supabase
      .from("organizations")
      .select("name, billing_email, phone, gstin, state_code, settings")
      .eq("id", invoice.organization_id)
      .maybeSingle(),
    invoice.payment_id
      ? supabase
          .from("payments")
          .select("cashfree_order_id, cashfree_payment_id, provider, plan_slug, billing_cycle")
          .eq("id", invoice.payment_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const orgSettings =
    org?.settings && typeof org.settings === "object"
      ? (org.settings as Record<string, unknown>)
      : {};
  const buyerAddress =
    typeof orgSettings.billing_address === "string"
      ? orgSettings.billing_address
      : "";
  const buyerFssai =
    typeof orgSettings.fssai_number === "string" ? orgSettings.fssai_number : "";

  const rawItems = Array.isArray(invoice.line_items)
    ? (invoice.line_items as InvoiceLineItem[])
    : [];

  const lineItems: InvoiceLineItem[] =
    rawItems.length > 0
      ? rawItems
      : [
          {
            description: `${appName} SaaS Subscription`,
            subtotal_paise: invoice.subtotal_paise,
            tax_paise: invoice.tax_paise,
            total_paise: invoice.total_paise,
          },
        ];

  const isIntraState = invoice.igst_paise === 0;
  const halfRate = Number(invoice.gst_rate_percent || 18) / 2;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/dashboard/subscription"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Subscription &amp; Billing</span>
        </Link>
        <PrintInvoiceButton />
      </div>

      {/* Printable GST Tax Invoice Document */}
      <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-6 border-b border-slate-200 pb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <ReceiptText className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-xl font-bold text-slate-900">{appName}</span>
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-800">
              {companyName}
            </p>
            {sellerGstin ? (
              <p className="mt-0.5 font-mono text-xs text-slate-600">
                GSTIN: {sellerGstin}
              </p>
            ) : null}
            <p className="mt-0.5 text-xs text-slate-500">
              State: {getIndianStateName(sellerStateCode)} · {supportEmail}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">
              Tax Invoice · {invoice.status}
            </span>
            <p className="mt-2 font-mono text-base font-bold text-slate-900">
              {invoice.invoice_number}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Issued:{" "}
              {new Date(invoice.issued_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
            {invoice.paid_at ? (
              <p className="text-xs text-slate-500">
                Paid:{" "}
                {new Date(invoice.paid_at).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            ) : null}
          </div>
        </div>

        {/* Bill To & Payment Reference */}
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="space-y-1 text-xs">
            <p className="font-bold uppercase tracking-wide text-slate-400">
              Billed To
            </p>
            <p className="text-sm font-bold text-slate-900">
              {invoice.buyer_name || org?.name || "Customer"}
            </p>
            {invoice.buyer_gstin || org?.gstin ? (
              <p className="font-mono text-slate-700">
                GSTIN: {invoice.buyer_gstin || org?.gstin}
              </p>
            ) : (
              <p className="text-slate-500">Unregistered / Consumer</p>
            )}
            {buyerFssai ? (
              <p className="font-mono text-slate-600">FSSAI: {buyerFssai}</p>
            ) : null}
            {buyerAddress ? (
              <p className="text-slate-600 whitespace-pre-line">{buyerAddress}</p>
            ) : null}
            <p className="text-slate-500">
              Place of Supply: {getIndianStateName(org?.state_code || sellerStateCode)}
            </p>
            {org?.billing_email ? (
              <p className="text-slate-500">{org.billing_email}</p>
            ) : null}
          </div>

          <div className="space-y-1 text-xs sm:text-right">
            <p className="font-bold uppercase tracking-wide text-slate-400">
              Payment Details
            </p>
            <p className="text-slate-700">
              SAC Code: <strong className="font-mono">998314</strong> (SaaS / IT
              Services)
            </p>
            {payment?.provider ? (
              <p className="capitalize text-slate-700">
                Gateway: <strong>{payment.provider}</strong>
              </p>
            ) : null}
            {payment?.cashfree_order_id ? (
              <p className="font-mono text-slate-600">
                Order: {payment.cashfree_order_id}
              </p>
            ) : null}
            {payment?.cashfree_payment_id ? (
              <p className="font-mono text-slate-600">
                Payment Ref: {payment.cashfree_payment_id}
              </p>
            ) : null}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="mt-8 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-y border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="py-2.5 pl-3 pr-3">#</th>
                <th className="py-2.5 pr-3">Description</th>
                <th className="py-2.5 pr-3">SAC</th>
                <th className="py-2.5 pr-3 text-right">Taxable Value</th>
                <th className="py-2.5 pr-3 text-right">GST</th>
                <th className="py-2.5 pr-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lineItems.map((item, idx) => (
                <tr key={`${item.description ?? "item"}-${idx}`}>
                  <td className="py-3 pl-3 pr-3 font-mono text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="py-3 pr-3 font-semibold text-slate-900">
                    {item.description || `${appName} Subscription`}
                  </td>
                  <td className="py-3 pr-3 font-mono text-slate-600">998314</td>
                  <td className="py-3 pr-3 text-right font-mono text-slate-700">
                    {formatPaise(
                      item.subtotal_paise ?? invoice.subtotal_paise,
                      invoice.currency
                    )}
                  </td>
                  <td className="py-3 pr-3 text-right font-mono text-slate-600">
                    {formatPaise(
                      item.tax_paise ?? invoice.tax_paise,
                      invoice.currency
                    )}
                  </td>
                  <td className="py-3 pr-3 text-right font-mono font-bold text-slate-900">
                    {formatPaise(
                      item.total_paise ?? invoice.total_paise,
                      invoice.currency
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Breakdown */}
        <div className="mt-6 flex justify-end">
          <dl className="w-full max-w-xs space-y-2 text-xs">
            <div className="flex justify-between text-slate-600">
              <dt>Taxable Subtotal</dt>
              <dd className="font-mono">
                {formatPaise(invoice.subtotal_paise, invoice.currency)}
              </dd>
            </div>
            {isIntraState ? (
              <>
                <div className="flex justify-between text-slate-600">
                  <dt>CGST ({halfRate}%)</dt>
                  <dd className="font-mono">
                    {formatPaise(invoice.cgst_paise, invoice.currency)}
                  </dd>
                </div>
                <div className="flex justify-between text-slate-600">
                  <dt>SGST ({halfRate}%)</dt>
                  <dd className="font-mono">
                    {formatPaise(invoice.sgst_paise, invoice.currency)}
                  </dd>
                </div>
              </>
            ) : (
              <div className="flex justify-between text-slate-600">
                <dt>IGST ({invoice.gst_rate_percent}%)</dt>
                <dd className="font-mono">
                  {formatPaise(invoice.igst_paise, invoice.currency)}
                </dd>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
              <dt>Grand Total</dt>
              <dd className="font-mono">
                {formatPaise(invoice.total_paise, invoice.currency)}
              </dd>
            </div>
          </dl>
        </div>

        {/* Amount in Words & Footer Note */}
        <div className="mt-6 rounded-xl bg-slate-50 p-4 text-xs text-slate-600">
          <p>
            <strong className="text-slate-800">Amount in words:</strong>{" "}
            {paiseToIndianWords(invoice.total_paise)}
          </p>
        </div>

        <footer className="mt-8 border-t border-slate-100 pt-4 text-[11px] text-slate-400">
          This is a computer-generated GST tax invoice issued by {companyName}{" "}
          and does not require a physical signature.
        </footer>
      </article>
    </div>
  );
}
