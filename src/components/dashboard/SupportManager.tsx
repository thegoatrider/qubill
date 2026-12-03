"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import type { SupportTicket } from "@/lib/types";

interface SupportManagerProps {
  organizationId: string | null;
  defaultName: string;
  defaultEmail: string;
  defaultPhone: string;
  tickets: SupportTicket[];
}

export function SupportManager({
  organizationId,
  defaultName,
  defaultEmail,
  defaultPhone,
  tickets,
}: SupportManagerProps) {
  const router = useRouter();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"normal" | "high" | "urgent">("normal");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSent(false);
    setSubmitting(true);

    try {
      const res = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          name: defaultName || defaultEmail,
          email: defaultEmail,
          phone: defaultPhone,
          subject,
          message,
          priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not submit ticket.");
        return;
      }

      setSubject("");
      setMessage("");
      setSent(true);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-4"
      >
        <h2 className="text-base font-bold text-slate-900">
          Submit a Support Request
        </h2>

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {sent ? (
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <span>Ticket created. Our onboarding team will respond shortly.</span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600">
              Subject *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Thermal printer setup / Outlet configuration"
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as "normal" | "high" | "urgent")
              }
              className="mt-1 block min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
            >
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent (Live counter issue)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600">
            Message *
          </label>
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe what you need help with..."
            className="mt-1 block w-full rounded-xl border border-slate-300 p-3 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {submitting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          <span>Send support request</span>
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <h2 className="text-base font-bold text-slate-900">Your Tickets</h2>
        {tickets.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            No support tickets submitted yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {tickets.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <p className="font-semibold text-slate-900">{t.subject}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(t.created_at).toLocaleString("en-IN")} · Priority:{" "}
                    {t.priority}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-700">
                  {t.status.replace("_", " ")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
