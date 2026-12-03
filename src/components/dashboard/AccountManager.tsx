"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, Loader2, LogOut, ShieldCheck, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface AccountManagerProps {
  userId: string;
  email: string;
  initialFullName: string;
  initialPhone: string;
}

export function AccountManager({
  userId,
  email,
  initialFullName,
  initialPhone,
}: AccountManagerProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(initialFullName);
  const [phone, setPhone] = useState(initialPhone);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passErr, setPassErr] = useState<string | null>(null);

  async function handleProfileSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone: phone.trim(),
        })
        .eq("id", userId);

      if (error) {
        setProfileErr(error.message);
        return;
      }

      setProfileMsg("Profile updated.");
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPassErr(null);
    setPassMsg(null);

    if (newPassword.length < 8) {
      setPassErr("Password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassErr("Passwords do not match.");
      return;
    }

    setSavingPass(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        setPassErr(error.message);
        return;
      }

      setNewPassword("");
      setConfirmPassword("");
      setPassMsg("Password updated across website and billing app.");
    } finally {
      setSavingPass(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleProfileSave}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <User className="h-5 w-5 text-slate-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">Owner Profile</h2>
        </div>

        {profileErr ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {profileErr}
          </div>
        ) : null}
        {profileMsg ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
            <Check className="h-3.5 w-3.5" />
            <span>{profileMsg}</span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Full name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Phone number
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">
            Verified Email (Unified Identity)
          </label>
          <input
            type="email"
            disabled
            value={email}
            className="mt-1 block min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500"
          />
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {savingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          <span>Save profile</span>
        </button>
      </form>

      <form
        onSubmit={handlePasswordSave}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-slate-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">
            Security & Password
          </h2>
        </div>

        {passErr ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {passErr}
          </div>
        ) : null}
        {passMsg ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
            <Check className="h-3.5 w-3.5" />
            <span>{passMsg}</span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              New password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 8 characters"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Confirm new password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingPass}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {savingPass ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          <span>Update password</span>
        </button>
      </form>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Session Control</h2>
            <p className="text-xs text-slate-500">
              Sign out of this browser session cleanly.
            </p>
          </div>
        </div>
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-red-200 px-4 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </form>
      </section>
    </div>
  );
}
