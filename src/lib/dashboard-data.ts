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

  const [profileRes, membershipRes, versionsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, phone, is_platform_admin, created_at, updated_at")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("app_versions")
      .select("*")
      .order("published_at", { ascending: false })
      .limit(10),
  ]);

  const orgId = membershipRes.data?.organization_id ?? null;

  const [
    orgRes,
    outletsRes,
    subRes,
    trialRes,
    licenseRes,
    devicesRes,
    paymentsRes,
    invoicesRes,
    ticketsRes,
  ] = orgId
    ? await Promise.all([
        supabase.from("organizations").select("*").eq("id", orgId).maybeSingle(),
        supabase
          .from("outlets")
          .select("*")
          .eq("organization_id", orgId)
          .order("is_primary", { ascending: false })
          .order("created_at", { ascending: true }),
        supabase
          .from("subscriptions")
          .select("*")
          .eq("organization_id", orgId)
          .maybeSingle(),
        supabase
          .from("trials")
          .select("*")
          .eq("organization_id", orgId)
          .maybeSingle(),
        supabase
          .from("licenses")
          .select("*")
          .eq("organization_id", orgId)
          .maybeSingle(),
        supabase
          .from("devices")
          .select("*")
          .eq("organization_id", orgId)
          .order("last_active_at", { ascending: false }),
        supabase
          .from("payments")
          .select("*")
          .eq("organization_id", orgId)
          .order("created_at", { ascending: false })
          .limit(25),
        supabase
          .from("invoices")
          .select("*")
          .eq("organization_id", orgId)
          .order("issued_at", { ascending: false })
          .limit(25),
        supabase
          .from("support_tickets")
          .select("*")
          .eq("organization_id", orgId)
          .order("created_at", { ascending: false })
          .limit(20),
      ])
    : [
        { data: null },
        { data: [] },
        { data: null },
        { data: null },
        { data: null },
        { data: [] },
        { data: [] },
        { data: [] },
        { data: [] },
      ];

  const appVersions: AppVersion[] = (versionsRes.data ?? []).map((v) => ({
    ...v,
    changelog: Array.isArray(v.changelog) ? v.changelog.map(String) : [],
  }));

  return {
    userId: user.id,
    userEmail: user.email ?? "",
    profile: (profileRes.data as Profile | null) ?? null,
    organization: (orgRes.data as Organization | null) ?? null,
    outlets: (outletsRes.data as Outlet[] | null) ?? [],
    subscription: (subRes.data as Subscription | null) ?? null,
    legacyTrial: (trialRes.data as Trial | null) ?? null,
    license: (licenseRes.data as License | null) ?? null,
    devices: (devicesRes.data as Device[] | null) ?? [],
    payments: (paymentsRes.data as Payment[] | null) ?? [],
    invoices: (invoicesRes.data as Invoice[] | null) ?? [],
    appVersions,
    tickets: (ticketsRes.data as SupportTicket[] | null) ?? [],
  };
}
