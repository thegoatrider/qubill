import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { getAppConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Refund Policy",
};

export default function RefundPolicyPage() {
  const { appName, supportEmail } = getAppConfig();

  return (
    <LegalPageShell title="Refund Policy" lastUpdated="December 2026">
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          1. Subscription Cancellations
        </h2>
        <p>
          You can cancel auto-renewal for your {appName} subscription anytime
          from your Owner Dashboard. Your workspace remains active until the end
          of the current billing cycle, and historical records remain
          exportable.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          2. Paid Subscriptions
        </h2>
        <p>
          Paid billing is not yet active in this foundation release. Final
          cancellation and refund eligibility terms will be published here
          before payments are enabled.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">3. Support</h2>
        <p>
          For billing or refund inquiries, reach out to{" "}
          <a
            href={`mailto:${supportEmail}`}
            className="font-medium text-emerald-700 underline"
          >
            {supportEmail}
          </a>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
