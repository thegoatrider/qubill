"use client";

import { useMemo, useState } from "react";
import {
  Download,
  ExternalLink,
  Laptop,
  MonitorSmartphone,
  Search,
  Smartphone,
} from "lucide-react";
import { buildCsv, type AdminDownloaderSummary } from "@/lib/admin-reports";
import type { Device, Organization, SoftwareDownload } from "@/lib/types";
import { triggerCsvDownload } from "./AdminReportsView";

interface AdminDownloadsViewProps {
  downloaders: AdminDownloaderSummary[];
  downloads: SoftwareDownload[];
  devices: Device[];
  organizations: Organization[];
}

type EventFilter =
  | "all"
  | "pwa_install"
  | "app_launch"
  | "installer_download"
  | "device_activated";

export function AdminDownloadsView({
  downloaders,
  downloads,
  devices,
  organizations,
}: AdminDownloadsViewProps) {
  const [search, setSearch] = useState("");
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [subView, setSubView] = useState<"users" | "events">("users");

  const orgNameById = useMemo(
    () => new Map(organizations.map((o) => [o.id, o.name])),
    [organizations]
  );

  const stats = useMemo(() => {
    const pwaInstalls = downloads.filter(
      (d) => d.event_type === "pwa_install"
    ).length;
    const appLaunches = downloads.filter(
      (d) => d.event_type === "app_launch"
    ).length;
    const activeDevices = devices.filter((d) => d.status === "active").length;
    return {
      uniqueDownloaders: downloaders.length,
      totalEvents: downloads.length,
      pwaInstalls,
      appLaunches,
      activeDevices,
    };
  }, [downloaders, downloads, devices]);

  const filteredDownloaders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return downloaders;
    return downloaders.filter(
      (d) =>
        d.customerName.toLowerCase().includes(q) ||
        d.email.toLowerCase().includes(q) ||
        d.organizationName.toLowerCase().includes(q) ||
        d.platforms.some((p) => p.toLowerCase().includes(q))
    );
  }, [downloaders, search]);

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return downloads.filter((ev) => {
      if (eventFilter !== "all" && ev.event_type !== eventFilter) return false;
      if (!q) return true;
      const orgName =
        ev.organization_name ||
        (ev.organization_id ? orgNameById.get(ev.organization_id) ?? "" : "");
      return (
        ev.full_name.toLowerCase().includes(q) ||
        ev.email.toLowerCase().includes(q) ||
        orgName.toLowerCase().includes(q) ||
        ev.platform.toLowerCase().includes(q) ||
        ev.source_page.toLowerCase().includes(q)
      );
    });
  }, [downloads, eventFilter, search, orgNameById]);

  function handleExportCsv() {
    if (subView === "users") {
      const csv = buildCsv(
        [
          "Customer",
          "Email",
          "Restaurant",
          "PWA Installs",
          "App Launches",
          "Device Activations",
          "Active Counter Devices",
          "Platforms",
          "Latest Version",
          "First Download",
          "Latest Activity",
        ],
        filteredDownloaders.map((d) => [
          d.customerName,
          d.email,
          d.organizationName,
          d.pwaInstalls,
          d.appLaunches,
          d.deviceActivations,
          d.activeDevicesCount,
          d.platforms.join(" | "),
          d.latestVersion,
          d.firstDownloadedAt,
          d.lastDownloadedAt,
        ])
      );
      triggerCsvDownload("qubill-software-downloaders.csv", csv);
      return;
    }

    const csv = buildCsv(
      [
        "Time",
        "Customer",
        "Email",
        "Restaurant",
        "Event Type",
        "Platform",
        "Version",
        "Source Page",
      ],
      filteredEvents.map((ev) => [
        ev.created_at,
        ev.full_name || "Guest",
        ev.email || "",
        ev.organization_name ||
          (ev.organization_id ? orgNameById.get(ev.organization_id) ?? "" : ""),
        ev.event_type,
        ev.platform,
        ev.app_version,
        ev.source_page,
      ])
    );
    triggerCsvDownload("qubill-download-events.csv", csv);
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Users / Orgs Downloaded
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {stats.uniqueDownloaders}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Unique accounts that installed or launched Qubilling
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">PWA Installs</p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {stats.pwaInstalls}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Installed to desktop / tablet home screen
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Billing App Launches
          </p>
          <p className="mt-1 text-xl font-bold text-sky-700">
            {stats.appLaunches}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Launches from Download &amp; Owner Dashboard
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p className="text-xs font-medium text-slate-500">
            Active Counter Devices
          </p>
          <p className="mt-1 text-xl font-bold text-indigo-700">
            {stats.activeDevices}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Licensed POS counters across all restaurants
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setSubView("users")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subView === "users"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Who Downloaded ({downloaders.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView("events")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subView === "events"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Activity Log ({downloads.length})
            </button>
          </div>

          <div className="relative w-64 max-w-full">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, restaurant, platform..."
              className="block min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-xs"
            />
          </div>

          {subView === "events" ? (
            <select
              value={eventFilter}
              onChange={(e) => setEventFilter(e.target.value as EventFilter)}
              className="min-h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
            >
              <option value="all">All event types</option>
              <option value="pwa_install">PWA Install</option>
              <option value="app_launch">App Launch</option>
              <option value="installer_download">Installer Download</option>
              <option value="device_activated">Device Activated</option>
            </select>
          ) : null}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Table */}
      {subView === "users" ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs overflow-x-auto">
          {filteredDownloaders.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No software downloads, installs, or device activations recorded
              yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3">Customer / Restaurant</th>
                  <th className="py-2.5 pr-3">Platforms</th>
                  <th className="py-2.5 pr-3 text-right">PWA Installs</th>
                  <th className="py-2.5 pr-3 text-right">App Launches</th>
                  <th className="py-2.5 pr-3 text-right">Active Devices</th>
                  <th className="py-2.5 pr-3">Version</th>
                  <th className="py-2.5">Latest Activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDownloaders.map((d) => (
                  <tr key={d.key} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900">
                        {d.organizationName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {d.customerName} · {d.email}
                      </p>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap gap-1">
                        {d.platforms.map((plat) => (
                          <span
                            key={plat}
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-700"
                          >
                            {plat === "android" || plat === "ios" ? (
                              <Smartphone className="h-2.5 w-2.5" />
                            ) : (
                              <Laptop className="h-2.5 w-2.5" />
                            )}
                            <span>{plat}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-right font-mono font-semibold text-emerald-700">
                      {d.pwaInstalls}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono text-sky-700">
                      {d.appLaunches}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono font-semibold text-indigo-700">
                      {d.activeDevicesCount}
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-600">
                      v{d.latestVersion}
                    </td>
                    <td className="py-3 whitespace-nowrap text-slate-500">
                      {new Date(d.lastDownloadedAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs overflow-x-auto">
          {filteredEvents.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No matching download events recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3">Time</th>
                  <th className="py-2.5 pr-3">User / Restaurant</th>
                  <th className="py-2.5 pr-3">Event</th>
                  <th className="py-2.5 pr-3">Platform</th>
                  <th className="py-2.5 pr-3">Version</th>
                  <th className="py-2.5">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((ev) => {
                  const orgName =
                    ev.organization_name ||
                    (ev.organization_id
                      ? orgNameById.get(ev.organization_id) ?? ""
                      : "");
                  return (
                    <tr key={ev.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 whitespace-nowrap text-slate-500">
                        {new Date(ev.created_at).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-slate-900">
                          {orgName || ev.full_name || "Guest Visitor"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {ev.email || "Anonymous visitor"}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <EventTypeBadge type={ev.event_type} />
                      </td>
                      <td className="py-2.5 pr-3 uppercase font-mono text-[11px] text-slate-700">
                        {ev.platform}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-600">
                        v{ev.app_version}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-500">
                        {ev.source_page}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}

function EventTypeBadge({ type }: { type: SoftwareDownload["event_type"] }) {
  if (type === "pwa_install" || type === "installer_download") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
        <Download className="h-3 w-3" />
        <span>{type === "pwa_install" ? "PWA Install" : "Installer Download"}</span>
      </span>
    );
  }
  if (type === "device_activated") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
        <MonitorSmartphone className="h-3 w-3" />
        <span>Device Activated</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
      <ExternalLink className="h-3 w-3" />
      <span>App Launch</span>
    </span>
  );
}
