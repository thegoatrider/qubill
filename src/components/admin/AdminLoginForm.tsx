"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ExternalLink,
  Loader2,
  LogOut,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface AdminLoginFormProps {
  appName: string;
  billingAppUrl: string;
  nextPath?: string;
  signedInEmail?: string | null;
}

export function AdminLoginForm({
  appName,
  billingAppUrl,
  nextPath,
  signedInEmail,
}: AdminLoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const safeNext =
    nextPath && nextPath.startsWith("/admin") && !nextPath.startsWith("//")
      ? nextPath
      : "/admin";

  async function handleSignOutCurrent() {
    setError(null);
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not sign out current user."
      );
    } finally {
      setSigningOut(false);
    }
  }

  async function handleAdminLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        return;
      }

      const verifyRes = await fetch("/api/admin/session", {
        method: "GET",
        cache: "no-store",
      });

      if (!verifyRes.ok) {
        await supabase.auth.signOut();
        setError(
          "This account is not authorized as a platform administrator. Please sign in with your verified admin credentials or use the Owner Login."
        );
        return;
      }

      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in right now. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-xl sm:p-8">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Platform Admin &amp; Demo Engine</span>
      </div>

      <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
        {appName} Admin Login
      </h1>
      <p className="mt-1.5 text-sm text-slate-400">
        Sign in to monitor signups, payments, software downloads, and overall
        platform reports. These same credentials also unlock Qubilling as your
        live demo engine.
      </p>

      {signedInEmail ? (
        <div className="mt-5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-100 space-y-3">
          <p>
            You are currently signed in as{" "}
            <strong className="font-semibold text-white">
              {signedInEmail}
            </strong>
            , which does not have platform administrator privileges.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={signingOut}
              onClick={handleSignOutCurrent}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
            >
              {signingOut ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              <span>Sign out &amp; switch account</span>
            </button>
            <Link
              href="/dashboard"
              className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              Go to Owner Dashboard
            </Link>
          </div>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-3 text-sm text-red-200"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleAdminLogin} className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="admin-email"
            className="block text-sm font-medium text-slate-200"
          >
            Admin Email
          </label>
          <input
            id="admin-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@qubill.in"
            className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="admin-password"
              className="block text-sm font-medium text-slate-200"
            >
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-amber-300 hover:text-amber-200"
            >
              Forgot password?
            </Link>
          </div>
          <input
            id="admin-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter admin password"
            className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Verifying admin access...</span>
            </>
          ) : (
            <>
              <span>Sign in to Admin Console</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <div className="mt-6 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
        <div className="flex items-start gap-2.5">
          <Sparkles
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
            aria-hidden="true"
          />
          <div className="text-xs leading-relaxed text-slate-400">
            <p className="font-semibold text-slate-200">
              Shared Credentials with Qubilling Demo Engine
            </p>
            <p className="mt-1">
              Use this exact email &amp; password on{" "}
              <a
                href={billingAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-emerald-400 underline hover:text-emerald-300"
              >
                <span>Qubilling</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>{" "}
              for uninterrupted product demos with complimentary entitlement.
            </p>
          </div>
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-slate-500">
        Looking for the restaurant owner portal?{" "}
        <Link
          href="/login"
          className="font-semibold text-slate-300 hover:text-white"
        >
          Go to Owner Login
        </Link>
      </p>
    </div>
  );
}
