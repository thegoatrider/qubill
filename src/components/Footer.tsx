import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { buildWhatsAppUrl, getAppConfig } from "@/lib/config";

export function Footer() {
  const { appName, companyName, supportEmail } = getAppConfig();
  const whatsappUrl = buildWhatsAppUrl();
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-semibold text-slate-900"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <ReceiptText className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>{appName}</span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-slate-600">
              Commercial restaurant billing, GST invoicing, multi-outlet
              operations, and installable PWA POS built on unified cloud
              infrastructure.
            </p>
            <p className="text-xs text-slate-500">
              {companyName} ·{" "}
              <a
                href={`mailto:${supportEmail}`}
                className="underline hover:text-slate-700"
              >
                {supportEmail}
              </a>
            </p>
          </div>

          <div className="text-sm">
            <h3 className="font-semibold text-slate-900">Platform</h3>
            <ul className="mt-3 space-y-2 text-slate-600">
              <li>
                <Link href="/features" className="hover:text-slate-900">
                  Features
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="hover:text-slate-900">
                  Pricing
                </Link>
              </li>
              <li>
                <Link href="/download" className="hover:text-slate-900">
                  Download / Install PWA
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-slate-900">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-slate-900">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-slate-900">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div className="text-sm">
            <h3 className="font-semibold text-slate-900">Account & Legal</h3>
            <ul className="mt-3 space-y-2 text-slate-600">
              <li>
                <Link href="/signup" className="hover:text-slate-900">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-slate-900">
                  Owner Login
                </Link>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-slate-900">
                  Admin Login
                </Link>
              </li>
              <li>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-slate-900"
                >
                  WhatsApp Support
                </a>
              </li>
              <li>
                <Link href="/terms" className="hover:text-slate-900">
                  Terms & Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="hover:text-slate-900">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="hover:text-slate-900">
                  Refund Policy
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-200 pt-6 text-xs text-slate-500">
          © {year} {companyName}. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
