"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Power, Store } from "lucide-react";
import { OutletCard } from "@/components/dashboard/OutletCard";
import type { Outlet } from "@/lib/types";

interface OutletsManagerProps {
  organizationId: string;
  organizationName: string;
  maxOutlets: number;
  outlets: Outlet[];
}

export function OutletsManager({
  organizationId,
  organizationName,
  maxOutlets,
  outlets,
}: OutletsManagerProps) {
  const router = useRouter();
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [gstin, setGstin] = useState("");
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const atLimit = outlets.length >= maxOutlets;

  async function handleAddOutlet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/outlets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          name,
          city,
          address,
          phone,
          gstin,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not add outlet.");
        return;
      }
      setName("");
      setCity("");
      setAddress("");
      setPhone("");
      setGstin("");
      setShowAdd(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(outlet: Outlet) {
    setError(null);
    setTogglingId(outlet.id);
    const nextStatus = (outlet.status ?? "active") === "active" ? "inactive" : "active";
    try {
      const res = await fetch(`/api/outlets/${outlet.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update outlet status.");
        return;
      }
      router.refresh();
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Store className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              {outlets.length} of {maxOutlets} outlets used
            </p>
            <p className="text-xs text-slate-500">
              Each outlet is strictly isolated under {organizationName}.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={atLimit}
          onClick={() => {
            setShowAdd((prev) => !prev);
            setError(null);
          }}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{atLimit ? "Plan limit reached" : "Add outlet"}</span>
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      {showAdd ? (
        <form
          onSubmit={handleAddOutlet}
          className="rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">Add new outlet</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Outlet name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Koramangala Branch"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Counter phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                GSTIN (optional)
              </label>
              <input
                type="text"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="29ABCDE1234F1Z5"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Street address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="100 Feet Road, Indiranagar"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Create outlet</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="space-y-4">
        {outlets.map((outlet) => (
          <div key={outlet.id} className="space-y-2">
            <OutletCard outlet={outlet} organizationName={organizationName} />
            {!outlet.is_primary ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={togglingId === outlet.id}
                  onClick={() => handleToggleStatus(outlet)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Power className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {(outlet.status ?? "active") === "active"
                      ? "Deactivate outlet"
                      : "Reactivate outlet"}
                  </span>
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
