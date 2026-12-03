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
          1. 60-Day Free Trial (Stub)
        </h2>
        <p>
          {appName} offers a 2-month (60-day) free trial with no credit card
          required so you can fully test the platform before purchasing a paid
          subscription.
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
