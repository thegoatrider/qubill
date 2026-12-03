"use client";

import { useState, type FormEvent } from "react";
import { Check, MapPin, Pencil, Phone, Store, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Outlet } from "@/lib/types";

interface OutletCardProps {
  outlet: Outlet;
  organizationName: string;
}

export function OutletCard({ outlet, organizationName }: OutletCardProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(outlet.name);
  const [city, setCity] = useState(outlet.city);
  const [address, setAddress] = useState(outlet.address);
  const [phone, setPhone] = useState(outlet.phone);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSavedNotice(false);

    if (!name.trim()) {
      setError("Outlet name cannot be empty.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase
        .from("outlets")
        .update({
          name: name.trim(),
          city: city.trim(),
          address: address.trim(),
          phone: phone.trim(),
        })
        .eq("id", outlet.id);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setEditing(false);
      setSavedNotice(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save outlet details."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Store className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Outlet details
              </h2>
              {outlet.is_primary ? (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  Primary
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500">
              Code: <span className="font-mono">{outlet.code}</span> ·{" "}
              {organizationName}
            </p>
          </div>
        </div>

        {!editing ? (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setSavedNotice(false);
              setError(null);
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit</span>
          </button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          {error}
        </div>
      ) : null}

      {savedNotice ? (
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Outlet details updated.</span>
        </div>
      ) : null}

      {editing ? (
        <form onSubmit={handleSave} className="mt-5 space-y-3.5">
          <div>
            <label
              htmlFor="outlet-name"
              className="block text-xs font-medium text-slate-600"
            >
              Outlet name
            </label>
            <input
              id="outlet-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="outlet-city"
                className="block text-xs font-medium text-slate-600"
              >
                City
              </label>
              <input
                id="outlet-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bengaluru"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="outlet-phone"
                className="block text-xs font-medium text-slate-600"
              >
                Counter phone
              </label>
              <input
                id="outlet-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="outlet-address"
              className="block text-xs font-medium text-slate-600"
            >
              Address
            </label>
            <input
              id="outlet-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop no., street, landmark"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setName(outlet.name);
                setCity(outlet.city);
                setAddress(outlet.address);
                setPhone(outlet.phone);
              }}
              className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          </div>
        </form>
      ) : (
        <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium text-slate-500">Outlet name</dt>
            <dd className="mt-1 font-semibold text-slate-900">{name}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Organization</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {organizationName}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Location</span>
            </dt>
            <dd className="mt-1 text-slate-700">
              {[address, city].filter(Boolean).join(", ") || "Not added yet"}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs font-medium text-slate-500">
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Counter phone</span>
            </dt>
            <dd className="mt-1 text-slate-700">{phone || "Not added yet"}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
