"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  LogOut,
  MonitorSmartphone,
  Printer,
  ShieldCheck,
  ShieldOff,
  User,
} from "lucide-react";
import { formatPaise, INDIAN_GST_STATES, isValidGstin } from "@/lib/gst";
import { createClient } from "@/lib/supabase/client";
import type {
  Device,
  Invoice,
  License,
  Organization,
  Profile,
  Subscription,
} from "@/lib/types";

interface CustomerProfileViewProps {
  userId: string;
  email: string;
  billingAppUrl: string;
  profile: Profile | null;
  organization: Organization | null;
  subscription: Subscription | null;
  license: License | null;
  devices: Device[];
  invoices: Invoice[];
  outletsCount: number;
}

export function CustomerProfileView({
  userId,
  email,
  billingAppUrl,
  profile,
  organization,
  subscription,
  license,
  devices,
  invoices,
  outletsCount,
}: CustomerProfileViewProps) {
  const router = useRouter();
  const orgSettings =
    organization?.settings && typeof organization.settings === "object"
      ? organization.settings
      : {};

  // 1. Business & Tax Profile state
  const [orgName, setOrgName] = useState(organization?.name ?? "");
  const [billingEmail, setBillingEmail] = useState(
    organization?.billing_email || email
  );
  const [orgPhone, setOrgPhone] = useState(
    organization?.phone || profile?.phone || ""
  );
  const [gstin, setGstin] = useState(organization?.gstin ?? "");
  const [stateCode, setStateCode] = useState(organization?.state_code || "29");
  const [fssaiNumber, setFssaiNumber] = useState(
    typeof orgSettings.fssai_number === "string" ? orgSettings.fssai_number : ""
  );
  const [billingAddress, setBillingAddress] = useState(
    typeof orgSettings.billing_address === "string"
      ? orgSettings.billing_address
      : ""
  );
  const [savingBusiness, setSavingBusiness] = useState(false);
  const [businessMsg, setBusinessMsg] = useState<string | null>(null);
  const [businessErr, setBusinessErr] = useState<string | null>(null);

  // 2. Personal Profile state
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // 3. Security & Password state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passErr, setPassErr] = useState<string | null>(null);

  // 4. Device revoke state
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [deviceErr, setDeviceErr] = useState<string | null>(null);

  const activeDevices = devices.filter((d) => d.status === "active");
  const initials = (
    profile?.full_name?.trim() ||
    email.split("@")[0] ||
    "Q"
  )
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  async function handleBusinessSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organization) return;

    setBusinessErr(null);
    setBusinessMsg(null);

    const normalizedGstin = gstin.trim().toUpperCase();
    if (normalizedGstin && !isValidGstin(normalizedGstin)) {
      setBusinessErr(
        "Please enter a valid 15-character Indian GSTIN (e.g. 29ABCDE1234F1Z5) or leave it blank."
      );
      return;
    }

    const cleanedFssai = fssaiNumber.replace(/\D/g, "");
    if (cleanedFssai && cleanedFssai.length !== 14) {
      setBusinessErr(
        "FSSAI license number should be 14 digits (or leave it blank)."
      );
      return;
    }

    setSavingBusiness(true);
    try {
      const supabase = createClient();
      const nextSettings: Record<string, unknown> = {
        ...orgSettings,
        fssai_number: cleanedFssai,
        billing_address: billingAddress.trim(),
      };

      const { error } = await supabase
        .from("organizations")
        .update({
          name: orgName.trim(),
          billing_email: billingEmail.trim().toLowerCase(),
          phone: orgPhone.trim(),
          gstin: normalizedGstin,
          state_code: stateCode,
          settings: nextSettings,
        })
        .eq("id", organization.id);

      if (error) {
        setBusinessErr(error.message);
        return;
      }

      setGstin(normalizedGstin);
      setFssaiNumber(cleanedFssai);
      setBusinessMsg("Business & tax profile saved.");
      router.refresh();
    } finally {
      setSavingBusiness(false);
    }
  }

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

      setProfileMsg("Personal details updated.");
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
      setPassMsg("Password updated across Qubill website and Qubilling POS.");
    } finally {
      setSavingPass(false);
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    if (!organization) return;
    setDeviceErr(null);
    setRevokingId(deviceId);
    try {
      const res = await fetch(`/api/devices/${deviceId}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: organization.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeviceErr(data.error || "Failed to revoke device.");
        return;
      }
      router.refresh();
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Profile Hero Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-bold ${
                profile?.is_platform_admin
                  ? "bg-amber-500 text-slate-950"
                  : "bg-emerald-600 text-white"
              }`}
            >
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-bold text-slate-900">
                  {profile?.full_name || organization?.name || "Your Profile"}
                </h1>
                {profile?.is_platform_admin ? (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    Platform Admin
                  </span>
                ) : null}
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-emerald-700">
                  {subscription?.status ?? "trialing"} ·{" "}
                  {subscription?.plan_slug ?? "growth"}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {email}
                {organization?.name ? ` · ${organization.name}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <a
              href={billingAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <span>Launch Qubilling</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <Link
              href="/dashboard/subscription"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <span>Manage Plan</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Section 1: Business & Tax Profile */}
      <form
        id="business"
        onSubmit={handleBusinessSave}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Business &amp; Tax Profile
              </h2>
              <p className="text-xs text-slate-500">
                Used on your GST subscription invoices and synced with Qubilling
                receipts.
              </p>
            </div>
          </div>
          {organization?.id ? (
            <code className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-600">
              Org ID: {organization.id.slice(0, 8)}...
            </code>
          ) : null}
        </div>

        {businessErr ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {businessErr}
          </div>
        ) : null}
        {businessMsg ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
            <Check className="h-3.5 w-3.5" />
            <span>{businessMsg}</span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Restaurant / Legal Business Name *
            </label>
            <input
              type="text"
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="e.g. Spice Route Kitchen Pvt. Ltd."
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Billing Email
            </label>
            <input
              type="email"
              value={billingEmail}
              onChange={(e) => setBillingEmail(e.target.value)}
              placeholder="billing@yourrestaurant.in"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              GSTIN <span className="font-normal text-slate-400">(15-digit, optional)</span>
            </label>
            <input
              type="text"
              maxLength={15}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="29ABCDE1234F1Z5"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              State &amp; GST State Code
            </label>
            <select
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              {INDIAN_GST_STATES.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.code} — {st.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              FSSAI License No. <span className="font-normal text-slate-400">(14-digit, optional)</span>
            </label>
            <input
              type="text"
              maxLength={14}
              inputMode="numeric"
              value={fssaiNumber}
              onChange={(e) => setFssaiNumber(e.target.value.replace(/\D/g, ""))}
              placeholder="11223344556677"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 font-mono text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Business Contact Phone
            </label>
            <input
              type="tel"
              value={orgPhone}
              onChange={(e) => setOrgPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">
            Registered Business / Billing Address
          </label>
          <textarea
            rows={2}
            value={billingAddress}
            onChange={(e) => setBillingAddress(e.target.value)}
            placeholder="Shop No., Street, Landmark, City, PIN Code"
            className="mt-1 block w-full rounded-xl border border-slate-300 p-3 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={savingBusiness || !organization}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {savingBusiness ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          <span>Save business &amp; tax details</span>
        </button>
      </form>

      {/* Section 2: Plan, Billing & GST Invoices Snapshot + Active POS Devices */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section
          id="billing"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <CreditCard className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">
                Plan &amp; GST Invoices
              </h2>
            </div>
            <Link
              href="/dashboard/subscription"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Upgrade / Billing →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
            <div>
              <p className="text-slate-500">Current Plan</p>
              <p className="mt-0.5 text-sm font-bold capitalize text-slate-900">
                {subscription?.plan_slug ?? "growth"}{" "}
                <span className="font-normal text-slate-500">
                  ({subscription?.billing_cycle ?? "monthly"})
                </span>
              </p>
            </div>
            <div>
              <p className="text-slate-500">Valid / Renewal Until</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {subscription?.current_period_end
                  ? new Date(subscription.current_period_end).toLocaleDateString(
                      "en-IN",
                      { day: "numeric", month: "short", year: "numeric" }
                    )
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Outlets Used</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {outletsCount} / {organization?.max_outlets ?? 3}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Devices Used</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {activeDevices.length} /{" "}
                {license?.max_devices ?? organization?.max_devices ?? 6}
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700">
              Recent GST Tax Invoices
            </p>
            {invoices.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No GST invoices yet. Invoices appear automatically after your
                first verified payment.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 text-xs">
                {invoices.slice(0, 5).map((inv) => (
                  <li
                    key={inv.id}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-mono font-semibold text-slate-900">
                        {inv.invoice_number}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(inv.issued_at).toLocaleDateString("en-IN")} ·{" "}
                        {formatPaise(inv.total_paise, inv.currency)}
                      </p>
                    </div>
                    <Link
                      href={`/dashboard/invoices/${inv.id}`}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3 w-3" />
                      <span>Tax Invoice</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Active POS Devices & Qubilling License Status */}
        <section
          id="devices"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <MonitorSmartphone
                className="h-5 w-5 text-emerald-600"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-slate-900">
                Qubilling License &amp; Active Counters
              </h2>
            </div>
            <Link
              href="/dashboard/devices"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Manage Devices →
            </Link>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-900 capitalize">
                {license?.entitlement_type ?? "trial"} License (
                {license?.status ?? "active"})
              </span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                Offline Ready · {license?.offline_validity_hours ?? 168}h
              </span>
            </div>
            <p className="mt-1 text-emerald-800">
              Sign into Qubilling with <strong>{email}</strong> to activate
              counters. Historical GST &amp; order exports are always enabled.
            </p>
          </div>

          {deviceErr ? (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {deviceErr}
            </div>
          ) : null}

          {activeDevices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
              No active counter devices yet. Open Qubilling on your POS counter
              to register your first device.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {activeDevices.slice(0, 5).map((dev) => (
                <li
                  key={dev.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {dev.device_name}
                    </p>
                    <p className="text-[11px] text-slate-500 uppercase">
                      {dev.platform} · v{dev.app_version} · Last active{" "}
                      {new Date(dev.last_active_at).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={revokingId === dev.id}
                    onClick={() => handleRevokeDevice(dev.id)}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-[11px] font-semibold text-slate-700 hover:border-red-300 hover:text-red-700 disabled:opacity-50"
                  >
                    <ShieldOff className="h-3 w-3" />
                    <span>{revokingId === dev.id ? "..." : "Revoke"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={billingAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <span>Open Qubilling POS</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <Link
              href="/dashboard/software"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>PWA Install Guide</span>
            </Link>
          </div>
        </section>
      </div>

      {/* Section 3: Personal Details & Password */}
      <div id="security" className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleProfileSave}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <User className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Personal Details
            </h2>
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

          <div className="space-y-3">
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
                Personal / Owner phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Verified Email (Shared Qubill &amp; Qubilling Login)
              </label>
              <input
                type="email"
                disabled
                value={email}
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {savingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>Save personal details</span>
          </button>
        </form>

        <form
          onSubmit={handlePasswordSave}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-slate-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Security &amp; Password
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

          <div className="space-y-3">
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
      </div>

      {/* Session Sign Out */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">Session Control</h2>
            <p className="text-xs text-slate-500">
              Sign out cleanly from this browser session.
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
