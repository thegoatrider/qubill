"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CalendarPlus,
  CheckCircle2,
  Gift,
  Loader2,
  Search,
  Shield,
  ShieldOff,
} from "lucide-react";
import { formatPaise } from "@/lib/gst";
import type {
  AppVersion,
  AuditLog,
  Device,
  Organization,
  Outlet,
  Payment,
  Plan,
  Subscription,
  SupportTicket,
} from "@/lib/types";

interface AdminConsoleProps {
  organizations: Organization[];
  outlets: Outlet[];
  subscriptions: Subscription[];
  payments: Payment[];
  devices: Device[];
  plans: Plan[];
  appVersions: AppVersion[];
  tickets: SupportTicket[];
  auditLogs: AuditLog[];
}

type AdminTab = "customers" | "pricing" | "releases" | "tickets" | "audit";

export function AdminConsole({
  organizations,
  outlets,
  subscriptions,
  payments,
  devices,
  plans,
  appVersions,
  tickets,
  auditLogs,
}: AdminConsoleProps) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("customers");
  const [search, setSearch] = useState("");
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

  const filteredOrgs = organizations.filter((org) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      org.name.toLowerCase().includes(q) ||
      (org.billing_email ?? "").toLowerCase().includes(q) ||
      org.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "customers", label: `Customers (${organizations.length})` },
            { id: "pricing", label: `Pricing (${plans.length})` },
            { id: "releases", label: `App Versions (${appVersions.length})` },
            {
              id: "tickets",
              label: `Support Tickets (${tickets.filter((t) => t.status === "open").length} open)`,
            },
            { id: "audit", label: `Audit Logs (${auditLogs.length})` },
          ] as { id: AdminTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-10 rounded-xl px-4 text-xs font-semibold transition ${
              tab === item.id
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {item.label}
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

      {/* Customers Tab */}
      {tab === "customers" ? (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search restaurant name, email, or org ID..."
              className="block min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-10 text-sm"
            />
          </div>

          {filteredOrgs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              No matching organizations found.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrgs.map((org) => {
                const orgSub = subscriptions.find(
                  (s) => s.organization_id === org.id
                );
                const orgOutlets = outlets.filter(
                  (o) => o.organization_id === org.id
                );
                const orgDevices = devices.filter(
                  (d) => d.organization_id === org.id
                );
                const orgPayments = payments.filter(
                  (p) => p.organization_id === org.id
                );

                return (
                  <article
                    key={org.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-slate-900">
                            {org.name}
                          </h2>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              (org.status ?? "active") === "active"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {org.status ?? "active"}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold capitalize text-slate-700">
                            Sub: {orgSub?.status ?? "none"} ({orgSub?.plan_slug ?? "—"})
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {org.billing_email || "No email"} · Org ID:{" "}
                          <code className="font-mono">{org.id}</code>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Outlets: {orgOutlets.length}/{org.max_outlets ?? 3} ·
                          Active Devices:{" "}
                          {orgDevices.filter((d) => d.status === "active").length}/
                          {org.max_devices ?? 6} · Payments: {orgPayments.length}
                          {orgSub?.trial_ends_at
                            ? ` · Trial ends ${new Date(orgSub.trial_ends_at).toLocaleDateString("en-IN")}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyKey === `extend:${org.id}`}
                          onClick={() =>
                            runAction(
                              `extend:${org.id}`,
                              {
                                action: "extend_trial",
                                organizationId: org.id,
                                extraDays: 30,
                              },
                              `Extended trial for ${org.name} by 30 days.`
                            )
                          }
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>+30d Trial</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyKey === `comp:${org.id}`}
                          onClick={() =>
                            runAction(
                              `comp:${org.id}`,
                              {
                                action: "grant_complimentary",
                                organizationId: org.id,
                                months: 3,
                                reason: "Platform admin complimentary grant",
                              },
                              `Granted 3 months complimentary access to ${org.name}.`
                            )
                          }
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                        >
                          <Gift className="h-3.5 w-3.5" />
                          <span>Complimentary 3m</span>
                        </button>

                        {(org.status ?? "active") === "active" ? (
                          <button
                            type="button"
                            disabled={busyKey === `suspend:${org.id}`}
                            onClick={() =>
                              runAction(
                                `suspend:${org.id}`,
                                {
                                  action: "suspend_org",
                                  organizationId: org.id,
                                },
                                `Suspended ${org.name}.`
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
                            disabled={busyKey === `reactivate:${org.id}`}
                            onClick={() =>
                              runAction(
                                `reactivate:${org.id}`,
                                {
                                  action: "reactivate_org",
                                  organizationId: org.id,
                                },
                                `Reactivated ${org.name}.`
                              )
                            }
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Shield className="h-3.5 w-3.5" />
                            <span>Reactivate</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Active devices quick revoke */}
                    {orgDevices.filter((d) => d.status === "active").length > 0 ? (
                      <div className="border-t border-slate-100 pt-3">
                        <p className="text-xs font-semibold text-slate-600">
                          Active devices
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
                                      organizationId: org.id,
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

                    {/* Recent payments */}
                    {orgPayments.length > 0 ? (
                      <div className="border-t border-slate-100 pt-3 text-xs text-slate-600">
                        Latest payment:{" "}
                        <strong>
                          {formatPaise(
                            orgPayments[0].amount_paise,
                            orgPayments[0].currency
                          )}
                        </strong>{" "}
                        ({orgPayments[0].status})
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>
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
