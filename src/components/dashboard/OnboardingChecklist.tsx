import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Sparkles } from "lucide-react";

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
  href: string;
  ctaLabel: string;
}

interface OnboardingChecklistProps {
  hasOutlet: boolean;
  hasBusinessProfile: boolean;
  hasDownloadedSoftware: boolean;
  hasActiveDevice: boolean;
}

export function OnboardingChecklist({
  hasOutlet,
  hasBusinessProfile,
  hasDownloadedSoftware,
  hasActiveDevice,
}: OnboardingChecklistProps) {
  const steps: OnboardingStep[] = [
    {
      id: "workspace",
      title: "Create restaurant workspace & primary outlet",
      description: "Your organization and first counter outlet are ready.",
      done: hasOutlet,
      href: "/dashboard/outlets",
      ctaLabel: "View outlets",
    },
    {
      id: "business",
      title: "Complete business & GST tax profile",
      description:
        "Add your GSTIN, FSSAI license, state code, and registered address for compliant bills & invoices.",
      done: hasBusinessProfile,
      href: "/dashboard/profile#business",
      ctaLabel: "Complete profile",
    },
    {
      id: "install",
      title: "Install or launch Qubilling POS",
      description:
        "Open Qubilling on your billing counter and install it as an offline-ready PWA.",
      done: hasDownloadedSoftware,
      href: "/dashboard/software",
      ctaLabel: "Install Qubilling",
    },
    {
      id: "device",
      title: "Activate your first counter device",
      description:
        "Register your tablet, desktop, or POS terminal to issue an offline-verified license.",
      done: hasActiveDevice,
      href: "/dashboard/devices",
      ctaLabel: "Activate device",
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const percent = Math.round((completedCount / steps.length) * 100);

  if (completedCount === steps.length) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Getting Started with Qubill</span>
          </div>
          <h2 className="mt-2 text-base font-bold text-slate-900">
            Complete your setup ({completedCount} of {steps.length} done)
          </h2>
        </div>

        <span className="font-mono text-sm font-bold text-emerald-700">
          {percent}%
        </span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
        <div
          className="h-full rounded-full bg-emerald-600 transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
              step.done
                ? "border-emerald-200/70 bg-emerald-50/40"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {step.done ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-300"
                  aria-hidden="true"
                />
              )}
              <div>
                <p
                  className={`text-xs font-bold ${
                    step.done ? "text-slate-500 line-through" : "text-slate-900"
                  }`}
                >
                  {step.title}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                  {step.description}
                </p>
              </div>
            </div>

            {!step.done ? (
              <Link
                href={step.href}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
              >
                <span>{step.ctaLabel}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}
