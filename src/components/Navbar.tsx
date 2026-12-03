import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { getAppConfig } from "@/lib/config";

export function Navbar() {
  const { appName } = getAppConfig();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 font-semibold tracking-tight text-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
            <ReceiptText className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg">{appName}</span>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-6 text-sm font-medium text-slate-600 lg:flex"
        >
          <Link href="/features" className="transition hover:text-slate-900">
            Features
          </Link>
          <Link href="/pricing" className="transition hover:text-slate-900">
            Pricing
          </Link>
          <Link href="/download" className="transition hover:text-slate-900">
            Install PWA
          </Link>
          <Link href="/faq" className="transition hover:text-slate-900">
            FAQ
          </Link>
          <Link href="/about" className="transition hover:text-slate-900">
            About
          </Link>
          <Link href="/contact" className="transition hover:text-slate-900">
            Contact
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-emerald-600 px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 sm:px-4"
          >
            Start 60-Day Trial
          </Link>
        </div>
      </div>
    </header>
  );
}
