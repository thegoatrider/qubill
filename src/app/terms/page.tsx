import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { getAppConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Terms of Service",
};

export default function TermsPage() {
  const { appName, supportEmail } = getAppConfig();

  return (
    <LegalPageShell title="Terms of Service" lastUpdated="December 2026">
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          1. Overview (Stub)
        </h2>
        <p>
          These placeholder Terms of Service govern your access to and use of{" "}
          {appName}. Replace this stub with counsel-reviewed terms prior to
          general availability and paid plan activation.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          2. Free Trial Accounts
        </h2>
        <p>
          New organizations receive a 60-day free trial to evaluate {appName}.
          No payment details are collected during the trial period.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          3. Account Responsibility & Contact
        </h2>
        <p>
          Organization owners are responsible for safeguarding login credentials
          and managing outlet records. For questions regarding these terms,
          contact{" "}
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
