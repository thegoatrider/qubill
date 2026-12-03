"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  KeyRound,
  Loader2,
  MonitorSmartphone,
  Plus,
  ShieldOff,
} from "lucide-react";
import type { Device, License, Outlet } from "@/lib/types";

interface DevicesManagerProps {
  organizationId: string;
  outlets: Outlet[];
  devices: Device[];
  license: License | null;
}

export function DevicesManager({
  organizationId,
  outlets,
  devices,
  license,
}: DevicesManagerProps) {
  const router = useRouter();
  const [deviceName, setDeviceName] = useState("");
  const [outletId, setOutletId] = useState(outlets[0]?.id ?? "");
  const [platform, setPlatform] = useState("pwa");
  const [activating, setActivating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeDevices = devices.filter((d) => d.status === "active");
  const maxDevices = license?.max_devices ?? 6;
  const outletMap = new Map(outlets.map((o) => [o.id, o.name]));

  async function handleActivate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setActivating(true);

    try {
      const res = await fetch("/api/devices/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          outletId,
          deviceName,
          platform,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not activate device.");
        return;
      }

      setDeviceName("");
      setNotice(
        data.signingConfigured
          ? "Device activated and Ed25519 signed license token issued."
          : "Device activated and license entitlement recorded (configure LICENSE_SIGNING_PRIVATE_KEY_PEM to emit Ed25519 offline tokens)."
      );
      router.refresh();
    } finally {
      setActivating(false);
    }
  }

  async function handleRevoke(deviceId: string) {
    setError(null);
    setNotice(null);
    setRevokingId(deviceId);
    try {
      const res = await fetch(`/api/devices/${deviceId}/revoke`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not revoke device.");
        return;
      }
      setNotice("Device and license activation revoked.");
      router.refresh();
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Entitlement Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Active Devices: {activeDevices.length} / {maxDevices}
              </h2>
              <p className="text-xs text-slate-500">
                License:{" "}
                <span className="font-semibold capitalize text-slate-700">
                  {license?.entitlement_type ?? "trial"}
                </span>{" "}
                · Offline validity: {license?.offline_validity_hours ?? 168}h ·
                Grace period: {license?.grace_period_days ?? 7} days
              </p>
            </div>
          </div>

          <a
            href="/api/licensing/public-key"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-emerald-700 underline hover:text-emerald-800"
          >
            View public verification key endpoint
          </a>
        </div>
      </section>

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

      {/* Activate Device Form */}
      <form
        onSubmit={handleActivate}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900">
          Activate a billing counter device
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Device name *
            </label>
            <input
              type="text"
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Front Counter iPad"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Assigned outlet *
            </label>
            <select
              required
              value={outletId}
              onChange={(e) => setOutletId(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">
              Platform
            </label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="pwa">Installable PWA (Browser)</option>
              <option value="android-tablet">Android Tablet</option>
              <option value="ipad">iPad / iOS</option>
              <option value="desktop-web">Windows / macOS Desktop</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={activating || outlets.length === 0}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {activating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          <span>Activate device & issue license</span>
        </button>
      </form>

      {/* Devices List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <h2 className="text-base font-bold text-slate-900">Registered Devices</h2>
        {devices.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No devices activated yet. Register a counter above or sign in from
            the billing web app.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {devices.map((device) => (
              <div
                key={device.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <MonitorSmartphone className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {device.device_name}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          device.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {device.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Outlet: {outletMap.get(device.outlet_id) ?? "—"} ·{" "}
                      {device.platform} · v{device.app_version} · Last active{" "}
                      {new Date(device.last_active_at).toLocaleString("en-IN")}
                    </p>
                  </div>
                </div>

                {device.status === "active" ? (
                  <button
                    type="button"
                    disabled={revokingId === device.id}
                    onClick={() => handleRevoke(device.id)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {revokingId === device.id ? "Revoking..." : "Revoke"}
                    </span>
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
