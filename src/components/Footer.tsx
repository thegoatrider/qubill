import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { buildWhatsAppUrl, getAppConfig } from "@/lib/config";

export function Footer() {
  const { appName, supportEmail } = getAppConfig();
  const whatsappUrl = buildWhatsAppUrl();
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm space-y-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 font-semibold text-slate-900"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <ReceiptText className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>{appName}</span>
            </Link>
            <p className="text-sm leading-relaxed text-slate-600">
              Simple, reliable billing and outlet management built for speed at
              the counter.
            </p>
            <p className="text-xs text-slate-500">
              Support:{" "}
              <a
                href={`mailto:${supportEmail}`}
                className="underline hover:text-slate-700"
              >
                {supportEmail}
              </a>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 text-sm sm:gap-12">
            <div>
              <h3 className="font-semibold text-slate-900">Product</h3>
              <ul className="mt-3 space-y-2 text-slate-600">
                <li>
                  <Link href="/#features" className="hover:text-slate-900">
                    Features
                  </Link>
                </li>
                <li>
                  <Link href="/#pricing" className="hover:text-slate-900">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link href="/#faq" className="hover:text-slate-900">
                    FAQ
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
              </ul>
            </div>

            <div>
              <h3 className="font-semibold text-slate-900">Legal</h3>
              <ul className="mt-3 space-y-2 text-slate-600">
                <li>
                  <Link href="/terms" className="hover:text-slate-900">
                    Terms of Service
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
        </div>

        <div className="mt-8 border-t border-slate-200 pt-6 text-xs text-slate-500">
          © {year} {appName}. All rights reserved.
        </div>
      </div>
    </footer>
  );
}
