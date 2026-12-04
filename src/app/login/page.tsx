import type { Metadata } from "next";
import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { getAppConfig } from "@/lib/config";

export const metadata: Metadata = {
  title: "Log In",
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string; verified?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { appName } = getAppConfig();
  const params = await searchParams;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 font-semibold text-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <ReceiptText className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg">{appName}</span>
        </Link>

        <LoginForm
          appName={appName}
          nextPath={params.next}
          initialError={params.error}
          initialVerified={params.verified === "1"}
        />
      </div>
    </div>
  );
}
