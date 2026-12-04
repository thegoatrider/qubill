import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ReceiptText } from "lucide-react";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { getRequestUser, requirePlatformAdmin } from "@/lib/auth-server";
import { getAppConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Login",
};

interface AdminLoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function AdminLoginPage({
  searchParams,
}: AdminLoginPageProps) {
  const { appName, billingAppUrl } = getAppConfig();
  const params = await searchParams;

  const adminCtx = await requirePlatformAdmin();
  if (adminCtx) {
    const safeNext =
      params.next &&
      params.next.startsWith("/admin") &&
      !params.next.startsWith("//")
        ? params.next
        : "/admin";
    redirect(safeNext);
  }

  const currentUser = await getRequestUser();

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-2 font-semibold text-white"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
            <ReceiptText className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-lg">{appName}</span>
          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
            Admin
          </span>
        </Link>

        <AdminLoginForm
          appName={appName}
          billingAppUrl={billingAppUrl}
          nextPath={params.next}
          signedInEmail={currentUser?.email ?? null}
        />
      </div>
    </div>
  );
}
