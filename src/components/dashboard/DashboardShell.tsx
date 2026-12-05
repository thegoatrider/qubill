"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCard,
  Download,
  ExternalLink,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MonitorSmartphone,
  ReceiptText,
  Shield,
  Store,
  UserCog,
  Users,
} from "lucide-react";

interface DashboardShellProps {
  appName: string;
  organizationName: string;
  userEmail: string;
  billingAppUrl: string;
  isPlatformAdmin: boolean;
  softwareAccessAllowed: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/profile", label: "Profile", icon: UserCog },
  { href: "/dashboard/subscription", label: "Subscription", icon: CreditCard },
  { href: "/dashboard/outlets", label: "Outlets", icon: Store },
  { href: "/dashboard/staff", label: "Staff & Roles", icon: Users },
  { href: "/dashboard/devices", label: "Devices", icon: MonitorSmartphone },
  { href: "/dashboard/software", label: "Software & PWA", icon: Download },
  { href: "/dashboard/support", label: "Support", icon: HelpCircle },
];

export function DashboardShell({
  appName,
  organizationName,
  userEmail,
  billingAppUrl,
  isPlatformAdmin,
  softwareAccessAllowed,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 font-semibold text-slate-900"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <ReceiptText className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-sm font-bold leading-tight">
                {appName}
              </span>
              <span className="block truncate text-xs font-normal text-slate-500">
                {organizationName}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {softwareAccessAllowed ? (
              <a
                href={billingAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  try {
                    void fetch("/api/downloads/track", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      keepalive: true,
                      body: JSON.stringify({
                        eventType: "app_launch",
                        sourcePage: "/dashboard",
                      }),
                    });
                  } catch {
                    // Non-blocking telemetry
                  }
                }}
                className="hidden min-h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 sm:inline-flex"
              >
                <span>Open Billing App</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <Link
                href="/dashboard/subscription"
                className="hidden min-h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 sm:inline-flex"
              >
                <span>Upgrade to Unlock POS</span>
              </Link>
            )}

            {isPlatformAdmin ? (
              <Link
                href="/admin"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            ) : null}

            <Link
              href="/dashboard/profile"
              className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-3 pl-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 md:inline-flex"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                {userEmail.slice(0, 2).toUpperCase()}
              </span>
              <span className="max-w-[140px] truncate">{userEmail}</span>
            </Link>

            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </div>

        {/* Mobile scrollable nav bar */}
        <nav
          aria-label="Dashboard sections"
          className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 lg:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-6 sm:px-6 lg:py-8">
        <aside className="hidden w-56 shrink-0 lg:block print:hidden">
          <nav aria-label="Sidebar" className="sticky top-24 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
