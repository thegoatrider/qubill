"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Shield,
  User,
} from "lucide-react";

interface NavbarAuthMenuProps {
  billingAppUrl: string;
}

interface AuthMeUser {
  id: string;
  email: string;
  fullName: string;
  organizationName: string;
  isPlatformAdmin: boolean;
}

function getInitials(fullName: string, email: string): string {
  const source = fullName.trim() || email.split("@")[0] || "U";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function getShortName(fullName: string, email: string): string {
  const trimmed = fullName.trim();
  if (trimmed) {
    return trimmed.split(/\s+/)[0];
  }
  return email.split("@")[0] || "Profile";
}

export function NavbarAuthMenu({ billingAppUrl }: NavbarAuthMenuProps) {
  const [status, setStatus] = useState<"loading" | "guest" | "authenticated">(
    "loading"
  );
  const [user, setUser] = useState<AuthMeUser | null>(null);
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { authenticated: false }))
      .then((data) => {
        if (!active) return;
        if (data?.authenticated && data?.user) {
          setUser(data.user as AuthMeUser);
          setStatus("authenticated");
        } else {
          setUser(null);
          setStatus("guest");
        }
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setStatus("guest");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (status === "loading") {
    return (
      <div
        aria-hidden="true"
        className="h-10 w-28 animate-pulse rounded-full bg-slate-100"
      />
    );
  }

  if (status === "guest" || !user) {
    return (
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
          Get Started
        </Link>
      </div>
    );
  }

  const initials = getInitials(user.fullName, user.email);
  const shortName = getShortName(user.fullName, user.email);

  function trackLaunch() {
    try {
      void fetch("/api/downloads/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          eventType: "app_launch",
          sourcePage: "navbar_profile",
        }),
      });
    } catch {
      // Non-blocking telemetry
    }
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pr-3 pl-1.5 text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
      >
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
            user.isPlatformAdmin
              ? "bg-amber-500 text-slate-950"
              : "bg-emerald-600 text-white"
          }`}
        >
          {initials}
        </span>
        <span className="max-w-[110px] truncate">{shortName}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-64 origin-top-right rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ring-1 ring-black/5"
        >
          <div className="border-b border-slate-100 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-bold text-slate-900">
                {user.fullName || shortName}
              </p>
              {user.isPlatformAdmin ? (
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  Admin
                </span>
              ) : null}
            </div>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            {user.organizationName ? (
              <p className="mt-0.5 truncate text-[11px] font-medium text-emerald-700">
                {user.organizationName}
              </p>
            ) : null}
          </div>

          <div className="py-1.5 space-y-0.5">
            <Link
              href="/dashboard/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <User className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span>My Profile &amp; Business Details</span>
            </Link>

            <Link
              href="/dashboard"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <LayoutDashboard
                className="h-4 w-4 text-slate-500"
                aria-hidden="true"
              />
              <span>Owner Dashboard</span>
            </Link>

            <a
              href={billingAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              onClick={() => {
                trackLaunch();
                setOpen(false);
              }}
              className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
            >
              <span className="flex items-center gap-2.5">
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>Launch Qubilling</span>
              </span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                POS
              </span>
            </a>

            {user.isPlatformAdmin ? (
              <Link
                href="/admin"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-50"
              >
                <Shield className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>Admin Console &amp; Reports</span>
              </Link>
            ) : null}
          </div>

          <div className="border-t border-slate-100 pt-1.5">
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-red-700 transition hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
