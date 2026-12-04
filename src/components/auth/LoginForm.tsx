"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface LoginFormProps {
  appName: string;
  nextPath?: string;
}

export function LoginForm({ appName, nextPath }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [needsOtp, setNeedsOtp] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const safeNext =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : "/dashboard";

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError) {
        if (signInError.message.toLowerCase().includes("email not confirmed")) {
          setNeedsOtp(true);
          setInfo(
            "Your email is not verified yet. Enter your OTP code below or request a new one."
          );
          return;
        }
        setError(signInError.message);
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

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: otp.replace(/\s+/g, ""),
        type: "signup",
      });

      if (verifyError) {
        setError(verifyError.message);
        return;
      }

      router.replace(safeNext);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not verify OTP code."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim().toLowerCase(),
      });
      if (resendError) {
        setError(resendError.message);
      } else {
        setInfo("A new verification code has been sent to your email.");
      }
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Log in to {appName}
      </h1>
      <p className="mt-1.5 text-sm text-slate-600">
        Access your owner dashboard, trial status, and outlet settings.
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {info ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {info}
        </div>
      ) : null}

      {needsOtp ? (
        <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="login-otp"
              className="block text-sm font-medium text-slate-700"
            >
              Email OTP code
            </label>
            <input
              id="login-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={8}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="123456"
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-xl tracking-[0.35em] text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Verifying...</span>
              </>
            ) : (
              <span>Verify & log in</span>
            )}
          </button>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <button
              type="button"
              disabled={resending}
              onClick={handleResendOtp}
              className="font-semibold text-emerald-700 hover:text-emerald-800"
            >
              {resending ? "Resending..." : "Resend OTP"}
            </button>
            <button
              type="button"
              onClick={() => {
                setNeedsOtp(false);
                setError(null);
                setInfo(null);
              }}
              className="text-slate-500 hover:text-slate-800"
            >
              Back to password login
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-slate-700"
            >
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@yourshop.com"
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="password"
                className="block text-sm font-medium text-slate-700"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="mt-1.5 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Log in</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-slate-600">
        New to {appName}?{" "}
        <Link
          href="/signup"
          className="font-semibold text-emerald-700 hover:text-emerald-800"
        >
          Create an account
        </Link>
      </p>

      <p className="mt-3 text-center text-xs text-slate-500">
        Platform administrator?{" "}
        <Link
          href="/admin/login"
          className="font-semibold text-slate-700 hover:text-slate-900"
        >
          Sign in to Admin Portal
        </Link>
      </p>
    </div>
  );
}
