import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { getAppConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Privacy Policy",
};

export default function PrivacyPage() {
  const { appName, supportEmail } = getAppConfig();

  return (
    <LegalPageShell title="Privacy Policy" lastUpdated="December 2026">
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          1. Information We Collect (Stub)
        </h2>
        <p>
          When you create a {appName} account, we collect your email address,
          organization name, and primary outlet details to provision your
          isolated workspace. Replace this stub with your final legal privacy
          notice before public launch.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          2. Data Isolation & Hosting
        </h2>
        <p>
          Workspace records are hosted in the Mumbai (ap-south-1) region and
          protected by database Row-Level Security so each organization can only
          access its own records.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-900">
          3. Contact & Deletion Requests
        </h2>
        <p>
          To request data export or account deletion, email{" "}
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
