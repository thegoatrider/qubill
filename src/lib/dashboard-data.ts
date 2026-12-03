import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "./config";
import { createClient } from "./supabase/server";
import type {
  AppVersion,
  Device,
  Invoice,
  License,
  Organization,
  Outlet,
  Payment,
  Profile,
  Subscription,
  SupportTicket,
  Trial,
} from "./types";

export interface DashboardContext {
  userId: string;
  userEmail: string;
  profile: Profile | null;
  organization: Organization | null;
  outlets: Outlet[];
  subscription: Subscription | null;
  legacyTrial: Trial | null;
  license: License | null;
  devices: Device[];
  payments: Payment[];
  invoices: Invoice[];
  appVersions: AppVersion[];
  tickets: SupportTicket[];
}

export async function loadDashboardContext(): Promise<DashboardContext> {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [
    profileRes,
    orgRes,
    outletsRes,
    subRes,
    trialRes,
    licenseRes,
    devicesRes,
    paymentsRes,
    invoicesRes,
    versionsRes,
    ticketsRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, is_platform_admin, created_at, updated_at")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("outlets")
      .select("*")
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true }),
    supabase
      .from("subscriptions")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("trials")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("licenses")
      .select("*")
      .order("created_at", { ascending: true })
      .limit(1),
    supabase
      .from("devices")
      .select("*")
      .order("last_active_at", { ascending: false }),
    supabase
      .from("payments")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("invoices")
      .select("*")
      .order("issued_at", { ascending: false })
      .limit(25),
    supabase
      .from("app_versions")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(10),
    supabase
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const appVersions: AppVersion[] = (versionsRes.data ?? []).map((v) => ({
    ...v,
    changelog: Array.isArray(v.changelog) ? v.changelog.map(String) : [],
  }));

  return {
    userId: user.id,
    userEmail: user.email ?? "",
    profile: (profileRes.data as Profile | null) ?? null,
    organization: (orgRes.data?.[0] as Organization | undefined) ?? null,
    outlets: (outletsRes.data as Outlet[] | null) ?? [],
    subscription: (subRes.data?.[0] as Subscription | undefined) ?? null,
    legacyTrial: (trialRes.data?.[0] as Trial | undefined) ?? null,
    license: (licenseRes.data as License[] | null)?.[0] ?? null,
    devices: (devicesRes.data as Device[] | null) ?? [],
    payments: (paymentsRes.data as Payment[] | null) ?? [],
    invoices: (invoicesRes.data as Invoice[] | null) ?? [],
    appVersions,
    tickets: (ticketsRes.data as SupportTicket[] | null) ?? [],
  };
}
