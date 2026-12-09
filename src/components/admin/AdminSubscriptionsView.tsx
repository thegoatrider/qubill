"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarCheck,
  Clock,
  Loader2,
  PlusCircle,
  Search,
} from "lucide-react";
import {
  calculateActivationDates,
  computeSubscriptionState,
  MANUAL_DURATION_LABELS,
  MANUAL_PAYMENT_METHODS,
  type ManualDurationPreset,
  type ManualPaymentMethod,
  type ManualSubscriptionRecord,
} from "@/lib/manual-subscriptions";
import { createClient } from "@/lib/supabase/client";
import type { Plan, Profile } from "@/lib/types";

interface AdminSubscriptionsViewProps {
  profiles: Profile[];
  manualSubscriptions: ManualSubscriptionRecord[];
  plans: Plan[];
}

type StatusFilter =
  | "all"
  | "active"
  | "expiring_soon"
  | "trial"
  | "expired"
  | "none";

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function AdminSubscriptionsView({
  profiles,
  manualSubscriptions,
  plans,
}: AdminSubscriptionsViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Activate / Extend form state
  const [selectedUserId, setSelectedUserId] = useState<string>(
    profiles[0]?.id ?? ""
  );
  const [planName, setPlanName] = useState<string>(
    plans[0]?.name ?? "Growth"
  );
  const [durationPreset, setDurationPreset] =
    useState<ManualDurationPreset>("1m");
  const [customDays, setCustomDays] = useState<number>(30);
  const [amountPaid, setAmountPaid] = useState<string>("0");
  const [paymentMethod, setPaymentMethod] =
    useState<ManualPaymentMethod>("UPI");
  const [note, setNote] = useState<string>("");

  const subByUserId = useMemo(() => {
    const map = new Map<string, ManualSubscriptionRecord>();
    for (const sub of manualSubscriptions) {
      map.set(sub.user_id, sub);
    }
    return map;
  }, [manualSubscriptions]);

  const rows = useMemo(() => {
    const now = new Date();
    return profiles.map((profile) => {
      const sub = subByUserId.get(profile.id) ?? null;
      const computed = computeSubscriptionState(sub, now);
      return {
        profile,
        sub,
        computed,
      };
    });
  }, [profiles, subByUserId]);

  const counts = useMemo(() => {
    let active = 0;
    let expiringSoon = 0;
    let trial = 0;
    let expired = 0;
    let none = 0;
    for (const row of rows) {
      if (row.computed.badge === "expiring_soon") expiringSoon += 1;
      if (row.computed.status === "active") active += 1;
      else if (row.computed.status === "trial") trial += 1;
      else if (row.computed.status === "expired") expired += 1;
      else none += 1;
    }
    return { active, expiringSoon, trial, expired, none };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(({ profile, sub, computed }) => {
      if (filter === "active" && computed.status !== "active") return false;
      if (filter === "expiring_soon" && !computed.isExpiringSoon) return false;
      if (filter === "trial" && computed.status !== "trial") return false;
      if (filter === "expired" && computed.status !== "expired") return false;
      if (filter === "none" && computed.status !== "none") return false;
      if (!q) return true;
      return (
        profile.full_name.toLowerCase().includes(q) ||
        profile.email.toLowerCase().includes(q) ||
        profile.phone.toLowerCase().includes(q) ||
        profile.id.toLowerCase().includes(q) ||
        (sub?.plan_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, filter]);

  const selectedRow = useMemo(
    () => rows.find((r) => r.profile.id === selectedUserId) ?? null,
    [rows, selectedUserId]
  );

  const activationPreview = useMemo(() => {
    if (!selectedUserId) return null;
    return calculateActivationDates({
      existing: selectedRow?.sub ?? null,
      durationPreset,
      customDays,
    });
  }, [selectedUserId, selectedRow, durationPreset, customDays]);

  function handleSelectForEdit(userId: string) {
    setSelectedUserId(userId);
    const existing = subByUserId.get(userId);
    if (existing?.plan_name) {
      setPlanName(existing.plan_name);
    }
  }

  async function getAdminAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    try {
      const supabase = createClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }
    } catch {
      // Fall back to cookie auth if browser session lookup fails
    }
    return headers;
  }

  async function handleActivateOrExtend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusyKey("activate");

    try {
      const res = await fetch("/api/admin/subscriptions", {
        method: "POST",
        credentials: "same-origin",
        headers: await getAdminAuthHeaders(),
        body: JSON.stringify({
          action: "activate_or_extend",
          userId: selectedUserId,
          planName: planName.trim(),
          durationPreset,
          customDays: durationPreset === "custom" ? customDays : undefined,
          amountPaid: Number(amountPaid || 0),
          paymentMethod,
          note: note.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update subscription.");
        return;
      }

      setNotice(
        data.extendedFromExisting
          ? `Extended subscription until ${formatShortDate(data.subscription?.expires_at)}.`
          : `Activated subscription until ${formatShortDate(data.subscription?.expires_at)}.`
      );
      setNote("");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update subscription."
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeactivateNow(userId: string, label: string) {
    setError(null);
    setNotice(null);
    setBusyKey(`deactivate:${userId}`);

    try {
      const res = await fetch("/api/admin/subscriptions", {
        method: "POST",
        credentials: "same-origin",
        headers: await getAdminAuthHeaders(),
        body: JSON.stringify({
          action: "deactivate",
          userId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to deactivate subscription.");
        return;
      }

      setNotice(`Deactivated subscription for ${label}.`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to deactivate subscription."
      );
    } finally {
      setBusyKey(null);
    }
  }

  function renderStatusBadge(row: (typeof rows)[number]) {
    const { status, badge, daysRemaining } = row.computed;

    if (badge === "expiring_soon") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span>
            Expiring in {daysRemaining}d ({status})
          </span>
        </span>
      );
    }

    if (badge === "active") {
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
          {status === "trial" ? "Trial Active" : "Active"} ({daysRemaining}d)
        </span>
      );
    }

    if (badge === "expired") {
      return (
        <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
          Expired
        </span>
      );
    }

    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
        None
      </span>
    );
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Activate / Extend Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-1">
          <div className="flex items-center gap-2">
            <PlusCircle className="h-5 w-5 text-slate-900" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              Activate / Extend
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Active subscriptions extend from their current expiry date. Expired
            or new users start from today.
          </p>

          <form onSubmit={handleActivateOrExtend} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="sub-user"
                className="block text-xs font-semibold text-slate-700"
              >
                Customer
              </label>
              <select
                id="sub-user"
                value={selectedUserId}
                onChange={(e) => handleSelectForEdit(e.target.value)}
                required
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {profiles.length === 0 ? (
                  <option value="">No customers found</option>
                ) : (
                  profiles.map((p) => {
                    const st = computeSubscriptionState(
                      subByUserId.get(p.id) ?? null
                    ).status;
                    return (
                      <option key={p.id} value={p.id}>
                        {p.full_name || p.email} ({p.email}) — {st}
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="sub-plan"
                className="block text-xs font-semibold text-slate-700"
              >
                Plan name
              </label>
              <input
                id="sub-plan"
                type="text"
                list="manual-plan-suggestions"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                required
                placeholder="e.g. Growth"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <datalist id="manual-plan-suggestions">
                {plans.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
                <option value="2-Month Trial" />
                <option value="Custom" />
              </datalist>
            </div>

            <div>
              <label
                htmlFor="sub-duration"
                className="block text-xs font-semibold text-slate-700"
              >
                Duration
              </label>
              <select
                id="sub-duration"
                value={durationPreset}
                onChange={(e) => {
                  const nextPreset = e.target.value as ManualDurationPreset;
                  setDurationPreset(nextPreset);
                  if (nextPreset === "2m_trial") {
                    setAmountPaid("0");
                  }
                }}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {(
                  Object.keys(MANUAL_DURATION_LABELS) as ManualDurationPreset[]
                ).map((preset) => (
                  <option key={preset} value={preset}>
                    {MANUAL_DURATION_LABELS[preset]}
                  </option>
                ))}
              </select>
            </div>

            {durationPreset === "custom" ? (
              <div>
                <label
                  htmlFor="sub-custom-days"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Custom days
                </label>
                <input
                  id="sub-custom-days"
                  type="number"
                  min={1}
                  max={3650}
                  value={customDays}
                  onChange={(e) => setCustomDays(Number(e.target.value) || 1)}
                  required
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="sub-amount"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Amount paid (₹)
                </label>
                <input
                  id="sub-amount"
                  type="number"
                  min={0}
                  step="0.01"
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="sub-method"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Payment method
                </label>
                <select
                  id="sub-method"
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as ManualPaymentMethod)
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {MANUAL_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="sub-note"
                className="block text-xs font-semibold text-slate-700"
              >
                Note
              </label>
              <input
                id="sub-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="UPI ref, cash receipt #, or internal note"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            {activationPreview ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <p className="font-semibold text-slate-800">
                  {activationPreview.extendedFromExisting
                    ? "Extending existing active subscription"
                    : "Starting fresh from today"}
                </p>
                <p className="mt-0.5">
                  New expiry:{" "}
                  <strong className="text-slate-900">
                    {formatShortDate(activationPreview.expiresAt)}
                  </strong>{" "}
                  ({activationPreview.status})
                </p>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={busyKey === "activate" || !selectedUserId}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busyKey === "activate" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CalendarCheck className="h-4 w-4" />
              )}
              <span>
                {activationPreview?.extendedFromExisting
                  ? "Extend Subscription"
                  : "Activate Subscription"}
              </span>
            </button>
          </form>
        </section>

        {/* Searchable Customer List */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-xs lg:col-span-2">
          <div className="border-b border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Customer Subscriptions ({filteredRows.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Status is computed live from expiry date at read time.
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, phone, plan..."
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All (${rows.length})` },
                  { id: "active", label: `Active (${counts.active})` },
                  {
                    id: "expiring_soon",
                    label: `Expiring in 7d (${counts.expiringSoon})`,
                  },
                  { id: "trial", label: `Trial (${counts.trial})` },
                  { id: "expired", label: `Expired (${counts.expired})` },
                  { id: "none", label: `None (${counts.none})` },
                ] as { id: StatusFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    filter === f.id
                      ? f.id === "expiring_soon"
                        ? "bg-amber-500 text-slate-950"
                        : "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-slate-500"
                    >
                      No customers match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const { profile, sub, computed } = row;
                    const isCanDeactivate =
                      computed.status === "active" ||
                      computed.status === "trial";
                    const deactivateKey = `deactivate:${profile.id}`;
                    const isSelected = selectedUserId === profile.id;

                    return (
                      <tr
                        key={profile.id}
                        className={
                          isSelected
                            ? "bg-amber-50/40"
                            : "hover:bg-slate-50/70"
                        }
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {profile.full_name || "Unnamed User"}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {profile.email}
                            {profile.phone ? ` · ${profile.phone}` : ""}
                          </div>
                        </td>

                        <td className="px-4 py-3 font-medium text-slate-700">
                          {sub?.plan_name || "—"}
                        </td>

                        <td className="px-4 py-3">{renderStatusBadge(row)}</td>

                        <td className="px-4 py-3 text-slate-700">
                          <div>{formatShortDate(sub?.expires_at)}</div>
                          {sub?.starts_at ? (
                            <div className="text-[10px] text-slate-400">
                              Started {formatShortDate(sub.starts_at)}
                            </div>
                          ) : null}
                        </td>

                        <td className="px-4 py-3 text-slate-600">
                          {sub ? (
                            <div>
                              <span className="font-medium text-slate-800">
                                ₹{Number(sub.amount_paid || 0).toLocaleString("en-IN")}
                              </span>{" "}
                              · {sub.payment_method}
                              {sub.note ? (
                                <div
                                  className="max-w-[160px] truncate text-[10px] text-slate-400"
                                  title={sub.note}
                                >
                                  {sub.note}
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSelectForEdit(profile.id)}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              {isCanDeactivate ? "Extend" : "Activate"}
                            </button>

                            {isCanDeactivate ? (
                              <button
                                type="button"
                                disabled={busyKey === deactivateKey}
                                onClick={() =>
                                  handleDeactivateNow(
                                    profile.id,
                                    profile.full_name || profile.email
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                              >
                                {busyKey === deactivateKey ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Ban className="h-3 w-3" />
                                )}
                                <span>Deactivate now</span>
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
