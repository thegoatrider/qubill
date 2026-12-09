"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  BarChart3,
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  Download,
  Gift,
  Loader2,
  Search,
  Shield,
  ShieldOff,
  Users,
} from "lucide-react";
import {
  buildCsv,
  buildDownloaderSummaries,
  buildPaymentRecords,
  buildSignupRecords,
  type AdminDataset,
} from "@/lib/admin-reports";
import { formatPaise } from "@/lib/gst";
import type { ManualSubscriptionRecord } from "@/lib/manual-subscriptions";
import type {
  AppVersion,
  AuditLog,
  Device,
  Invoice,
  Organization,
  OrganizationMember,
  Outlet,
  Payment,
  Plan,
  Profile,
  SoftwareDownload,
  Subscription,
  SupportTicket,
} from "@/lib/types";
import { AdminDownloadsView } from "./AdminDownloadsView";
import { AdminPaymentsView } from "./AdminPaymentsView";
import { AdminReportsView, triggerCsvDownload } from "./AdminReportsView";
import { AdminSubscriptionsView } from "./AdminSubscriptionsView";

interface AdminConsoleProps {
  adminUserId: string;
  adminEmail: string;
  billingAppUrl: string;
  profiles: Profile[];
  memberships: OrganizationMember[];
  organizations: Organization[];
  outlets: Outlet[];
  subscriptions: Subscription[];
  manualSubscriptions: ManualSubscriptionRecord[];
  payments: Payment[];
  invoices: Invoice[];
  devices: Device[];
  downloads: SoftwareDownload[];
  plans: Plan[];
  appVersions: AppVersion[];
  tickets: SupportTicket[];
  auditLogs: AuditLog[];
}

type AdminTab =
  | "reports"
  | "subscriptions"
  | "signups"
  | "payments"
  | "downloads"
  | "pricing"
  | "releases"
  | "tickets"
  | "audit";

type SignupFilter = "all" | "paid" | "trialing" | "downloaded" | "not_downloaded";

export function AdminConsole({
  adminUserId,
  adminEmail,
  billingAppUrl,
  profiles,
  memberships,
  organizations,
  outlets,
  subscriptions,
  manualSubscriptions,
  payments,
  invoices,
  devices,
  downloads,
  plans,
  appVersions,
  tickets,
  auditLogs,
}: AdminConsoleProps) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("reports");
  const [search, setSearch] = useState("");
  const [signupFilter, setSignupFilter] = useState<SignupFilter>("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Release form state
  const [newVersion, setNewVersion] = useState("");
  const [newChannel, setNewChannel] = useState<"stable" | "beta">("stable");
  const [newNotes, setNewNotes] = useState("");
  const [newChangelog, setNewChangelog] = useState("");

  async function runAction(key: string, payload: Record<string, unknown>, okMsg: string) {
    setError(null);
    setNotice(null);
    setBusyKey(key);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Admin action failed.");
        return;
      }
      setNotice(okMsg);
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePublishVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(
      "publish-version",
      {
        action: "create_app_version",
        version: newVersion,
        channel: newChannel,
        release_notes: newNotes,
        changelog: newChangelog
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
      },
      `Published version v${newVersion}.`
    );
    setNewVersion("");
    setNewNotes("");
    setNewChangelog("");
  }

  const dataset: AdminDataset = useMemo(
    () => ({
      profiles,
      memberships,
      organizations,
      outlets,
      subscriptions,
      payments,
      invoices,
      devices,
      downloads,
      plans,
    }),
    [
      profiles,
      memberships,
      organizations,
      outlets,
      subscriptions,
      payments,
      invoices,
      devices,
      downloads,
      plans,
    ]
  );

  const signups = useMemo(() => buildSignupRecords(dataset), [dataset]);
  const paymentRecords = useMemo(() => buildPaymentRecords(dataset), [dataset]);
  const downloaders = useMemo(
    () => buildDownloaderSummaries(dataset),
    [dataset]
  );

  const adminDemoOrg = useMemo(() => {
    const memberOrgId =
      memberships.find((m) => m.user_id === adminUserId)?.organization_id ??
      organizations.find((o) => o.owner_id === adminUserId)?.id ??
      null;
    const org = memberOrgId
      ? organizations.find((o) => o.id === memberOrgId) ?? null
      : null;
    const sub = org
      ? subscriptions.find((s) => s.organization_id === org.id) ?? null
      : null;
    return {
      name: org?.name ?? null,
      active: sub?.status === "complimentary" || sub?.status === "active",
    };
  }, [memberships, organizations, subscriptions, adminUserId]);

  const filteredSignups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return signups.filter((row) => {
      if (signupFilter === "paid" && !row.hasPaid) return false;
      if (signupFilter === "trialing" && row.subscriptionStatus !== "trialing") {
        return false;
      }
      if (signupFilter === "downloaded" && !row.hasDownloaded) return false;
      if (signupFilter === "not_downloaded" && row.hasDownloaded) return false;
      if (!q) return true;
      return (
        row.fullName.toLowerCase().includes(q) ||
        row.email.toLowerCase().includes(q) ||
        row.phone.toLowerCase().includes(q) ||
        row.organizationName.toLowerCase().includes(q) ||
        row.city.toLowerCase().includes(q) ||
        (row.organizationId ?? "").toLowerCase().includes(q)
      );
    });
  }, [signups, search, signupFilter]);

  function handleExportSignupsCsv() {
    const csv = buildCsv(
      [
        "Full Name",
        "Email",
        "Phone",
        "Restaurant",
        "City",
        "Signed Up At",
        "Plan",
        "Status",
        "Paid?",
        "Total Paid (INR)",
        "Downloaded Software?",
        "Download Events",
        "Active Devices",
      ],
      filteredSignups.map((s) => [
        s.fullName,
        s.email,
        s.phone,
        s.organizationName,
        s.city,
        s.signedUpAt,
        s.planSlug,
        s.subscriptionStatus,
        s.hasPaid ? "Yes" : "No",
        (s.totalPaidPaise / 100).toFixed(2),
        s.hasDownloaded ? "Yes" : "No",
        s.downloadCount,
        s.activeDevicesCount,
      ])
    );
    triggerCsvDownload("qubill-signups.csv", csv);
  }

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 print:hidden">
        {(
          [
            {
              id: "reports",
              label: "Overall Reports",
              icon: <BarChart3 className="h-3.5 w-3.5" />,
            },
            {
              id: "subscriptions",
              label: `Subscriptions (${manualSubscriptions.length})`,
              icon: <CalendarPlus className="h-3.5 w-3.5" />,
            },
            {
              id: "signups",
              label: `Signups (${signups.length})`,
              icon: <Users className="h-3.5 w-3.5" />,
            },
            {
              id: "payments",
              label: `Payments (${paymentRecords.filter((p) => p.status === "captured").length}/${paymentRecords.length})`,
              icon: <CreditCard className="h-3.5 w-3.5" />,
            },
            {
              id: "downloads",
              label: `Downloads (${downloaders.length})`,
              icon: <Download className="h-3.5 w-3.5" />,
            },
            { id: "pricing", label: `Pricing (${plans.length})` },
            { id: "releases", label: `App Versions (${appVersions.length})` },
            {
              id: "tickets",
              label: `Support (${tickets.filter((t) => t.status === "open").length} open)`,
            },
            { id: "audit", label: `Audit Logs (${auditLogs.length})` },
          ] as { id: AdminTab; label: string; icon?: React.ReactNode }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold transition ${
              tab === item.id
                ? "bg-slate-900 text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {item.icon ?? null}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      {/* Overall Reports Tab */}
      {tab === "reports" ? (
        <AdminReportsView
          dataset={dataset}
          signups={signups}
          paymentRecords={paymentRecords}
          billingAppUrl={billingAppUrl}
          adminEmail={adminEmail}
          demoOrgName={adminDemoOrg.name}
          demoEntitlementActive={adminDemoOrg.active}
          busyDemoAction={busyKey === "ensure-demo-engine"}
          onEnsureDemoEngine={() =>
            runAction(
              "ensure-demo-engine",
              { action: "ensure_demo_engine" },
              "Qubilling Demo Engine entitlement is active and valid for 10 years (25 outlets, 50 devices)."
            )
          }
        />
      ) : null}

      {/* Manual Subscriptions Tab */}
      {tab === "subscriptions" ? (
        <AdminSubscriptionsView
          profiles={profiles}
          manualSubscriptions={manualSubscriptions}
          plans={plans}
        />
      ) : null}

      {/* Signups Tab */}
      {tab === "signups" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-72 max-w-full">
                <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, restaurant, email, phone, city..."
                  className="block min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-10 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: "All Signups" },
                    { id: "paid", label: "Paid" },
                    { id: "trialing", label: "Trialing" },
                    { id: "downloaded", label: "Downloaded App" },
                    { id: "not_downloaded", label: "Not Downloaded" },
                  ] as { id: SignupFilter; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSignupFilter(opt.id)}
                    className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${
                      signupFilter === opt.id
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportSignupsCsv}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV ({filteredSignups.length})</span>
            </button>
          </div>

          {filteredSignups.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              No matching signups found.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSignups.map((row) => {
                const orgId = row.organizationId;
                const orgDevices = orgId
                  ? devices.filter((d) => d.organization_id === orgId)
                  : [];

                return (
                  <article
                    key={row.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-slate-900">
                            {row.organizationName}
                          </h2>
                          {row.isPlatformAdmin ? (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                              Admin / Demo Engine
                            </span>
                          ) : null}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              row.organizationStatus === "active"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {row.organizationStatus}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-700">
                            Sub: {row.subscriptionStatus} ({row.planSlug})
                          </span>
                          {row.hasPaid ? (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                              Paid {formatPaise(row.totalPaidPaise)}
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                              Unpaid
                            </span>
                          )}
                          {row.hasDownloaded ? (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                              Downloaded ({row.downloadCount || row.totalDevicesCount})
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                              Not downloaded
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          <strong>{row.fullName}</strong> ·{" "}
                          {row.email || "No email"}
                          {row.phone ? ` · ${row.phone}` : ""}
                          {row.city ? ` · ${row.city}` : ""}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Signed up{" "}
                          {row.signedUpAt
                            ? new Date(row.signedUpAt).toLocaleString("en-IN", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })
                            : "—"}
                          {" · "}Outlets: {row.outletCount}/{row.maxOutlets}
                          {" · "}Active Devices: {row.activeDevicesCount}/
                          {row.maxDevices}
                          {row.trialEndsAt &&
                          row.subscriptionStatus === "trialing"
                            ? ` · Trial ends ${new Date(row.trialEndsAt).toLocaleDateString("en-IN")}`
                            : ""}
                        </p>
                      </div>

                      {orgId ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `extend:${orgId}`}
                            onClick={() =>
                              runAction(
                                `extend:${orgId}`,
                                {
                                  action: "extend_trial",
                                  organizationId: orgId,
                                  extraDays: 30,
                                },
                                `Extended trial for ${row.organizationName} by 30 days.`
                              )
                            }
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            <span>+30d Trial</span>
                          </button>

                          <button
                            type="button"
                            disabled={busyKey === `comp:${orgId}`}
                            onClick={() =>
                              runAction(
                                `comp:${orgId}`,
                                {
                                  action: "grant_complimentary",
                                  organizationId: orgId,
                                  months: 3,
                                  reason: "Platform admin complimentary grant",
                                },
                                `Granted 3 months complimentary access to ${row.organizationName}.`
                              )
                            }
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                          >
                            <Gift className="h-3.5 w-3.5" />
                            <span>Complimentary 3m</span>
                          </button>

                          {row.organizationStatus === "active" ? (
                            <button
                              type="button"
                              disabled={busyKey === `suspend:${orgId}`}
                              onClick={() =>
                                runAction(
                                  `suspend:${orgId}`,
                                  {
                                    action: "suspend_org",
                                    organizationId: orgId,
                                  },
                                  `Suspended ${row.organizationName}.`
                                )
                              }
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Suspend</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyKey === `reactivate:${orgId}`}
                              onClick={() =>
                                runAction(
                                  `reactivate:${orgId}`,
                                  {
                                    action: "reactivate_org",
                                    organizationId: orgId,
                                  },
                                  `Reactivated ${row.organizationName}.`
                                )
                              }
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <Shield className="h-3.5 w-3.5" />
                              <span>Reactivate</span>
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>

                    {/* Active devices quick revoke */}
                    {orgId &&
                    orgDevices.filter((d) => d.status === "active").length >
                      0 ? (
                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs font-semibold text-slate-600">
                          Active counter devices
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {orgDevices
                            .filter((d) => d.status === "active")
                            .map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() =>
                                  runAction(
                                    `revoke:${d.id}`,
                                    {
                                      action: "revoke_device",
                                      deviceId: d.id,
                                      organizationId: orgId,
                                    },
                                    `Revoked device ${d.device_name}.`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 hover:border-red-300 hover:text-red-700"
                              >
                                <ShieldOff className="h-3 w-3" />
                                <span>Revoke {d.device_name}</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* Payments Tab */}
      {tab === "payments" ? (
        <AdminPaymentsView payments={paymentRecords} />
      ) : null}

      {/* Software Downloads Tab */}
      {tab === "downloads" ? (
        <AdminDownloadsView
          downloaders={downloaders}
          downloads={downloads}
          devices={devices}
          organizations={organizations}
        />
      ) : null}

      {/* Pricing Management Tab */}
      {tab === "pricing" ? (
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <PlanEditorCard
              key={plan.id}
              plan={plan}
              busy={busyKey === `plan:${plan.id}`}
              onSave={(vals) =>
                runAction(
                  `plan:${plan.id}`,
                  { action: "update_plan", planId: plan.id, ...vals },
                  `Updated pricing & limits for ${plan.name}.`
                )
              }
            />
          ))}
        </div>
      ) : null}

      {/* App Versions Tab */}
      {tab === "releases" ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handlePublishVersion}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">
              Publish New PWA Version
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Version (semver) *
                </label>
                <input
                  type="text"
                  required
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="1.1.0"
                  className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Channel
                </label>
                <select
                  value={newChannel}
                  onChange={(e) =>
                    setNewChannel(e.target.value as "stable" | "beta")
                  }
                  className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="stable">Stable</option>
                  <option value="beta">Beta</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Release summary *
              </label>
              <input
                type="text"
                required
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Improved thermal receipt layout and faster sync"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Changelog items (one per line)
              </label>
              <textarea
                rows={4}
                value={newChangelog}
                onChange={(e) => setNewChangelog(e.target.value)}
                placeholder={"Added 58mm receipt alignment\nImproved UPI split tender"}
                className="mt-1 block w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busyKey === "publish-version"}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {busyKey === "publish-version" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : null}
              <span>Publish release</span>
            </button>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900">
              Published Versions
            </h2>
            <ul className="mt-4 divide-y divide-slate-100 text-sm">
              {appVersions.map((v) => (
                <li key={v.id} className="py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">
                      v{v.version}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-600">
                      {v.channel}
                    </span>
                    {v.is_current ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        Current
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {v.release_notes}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {/* Support Tickets Tab */}
      {tab === "tickets" ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <h2 className="text-base font-bold text-slate-900">Support Queue</h2>
          {tickets.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No tickets yet.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {t.subject}
                    </p>
                    <p className="text-xs text-slate-500">
                      {t.name} ({t.email}) · {t.phone || "No phone"} · Priority:{" "}
                      {t.priority}
                    </p>
                    <p className="mt-1.5 text-sm text-slate-700">{t.message}</p>
                  </div>

                  <select
                    value={t.status}
                    onChange={(e) =>
                      runAction(
                        `ticket:${t.id}`,
                        {
                          action: "update_ticket_status",
                          ticketId: t.id,
                          status: e.target.value,
                        },
                        `Updated ticket status to ${e.target.value}.`
                      )
                    }
                    className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Audit Logs Tab */}
      {tab === "audit" ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs overflow-x-auto">
          <h2 className="text-base font-bold text-slate-900">
            Sensitive Action Audit Trail
          </h2>
          {auditLogs.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No audit entries yet.</p>
          ) : (
            <table className="mt-4 w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Action</th>
                  <th className="py-2 pr-3">Resource</th>
                  <th className="py-2">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-slate-500">
                      {new Date(log.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="py-2 pr-3 font-mono font-semibold text-slate-900">
                      {log.action}
                    </td>
                    <td className="py-2 pr-3 text-slate-700">
                      {log.resource_type}
                    </td>
                    <td className="py-2 font-mono text-[11px] text-slate-500">
                      {JSON.stringify(log.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}
    </div>
  );
}

function PlanEditorCard({
  plan,
  busy,
  onSave,
}: {
  plan: Plan;
  busy: boolean;
  onSave: (vals: {
    monthly_price: number;
    quarterly_price: number;
    annual_price: number;
    max_outlets: number;
    max_devices: number;
  }) => void;
}) {
  const [monthly, setMonthly] = useState(plan.monthly_price);
  const [quarterly, setQuarterly] = useState(plan.quarterly_price);
  const [annual, setAnnual] = useState(plan.annual_price);
  const [maxOutlets, setMaxOutlets] = useState(plan.max_outlets ?? 1);
  const [maxDevices, setMaxDevices] = useState(plan.max_devices ?? 2);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          monthly_price: monthly,
          quarterly_price: quarterly,
          annual_price: annual,
          max_outlets: maxOutlets,
          max_devices: maxDevices,
        });
      }}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-3"
    >
      <h3 className="text-base font-bold text-slate-900">
        {plan.name}{" "}
        <span className="font-mono text-xs font-normal text-slate-500">
          ({plan.slug})
        </span>
      </h3>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <label className="block">
          <span className="text-slate-500">Monthly</span>
          <input
            type="number"
            min={0}
            value={monthly}
            onChange={(e) => setMonthly(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-slate-500">Quarterly</span>
          <input
            type="number"
            min={0}
            value={quarterly}
            onChange={(e) => setQuarterly(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-slate-500">Annual</span>
          <input
            type="number"
            min={0}
            value={annual}
            onChange={(e) => setAnnual(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <label className="block">
          <span className="text-slate-500">Max outlets</span>
          <input
            type="number"
            min={1}
            value={maxOutlets}
            onChange={(e) => setMaxOutlets(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-slate-500">Max devices</span>
          <input
            type="number"
            min={1}
            value={maxDevices}
            onChange={(e) => setMaxDevices(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={busy}
        className="min-h-9 w-full rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
      >
        {busy ? "Saving..." : "Update plan"}
      </button>
    </form>
  );
}
