export type BillingCycle = "quarterly" | "semi_annual" | "annual";

export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "cancelled"
  | "expired"
  | "complimentary";

export type OrgRole =
  | "owner"
  | "admin"
  | "manager"
  | "cashier"
  | "kitchen"
  | "staff";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  is_platform_admin: boolean;
  created_at: string;
  updated_at: string;
}

export interface Plan {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  currency: string;
  monthly_price: number;
  quarterly_price: number;
  semi_annual_price?: number;
  annual_price: number;
  max_outlets?: number;
  max_devices?: number;
  trial_days?: number;
  gst_rate_percent?: number;
  features: string[];
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface Organization {
  id: string;
  owner_id: string;
  name: string;
  slug?: string | null;
  billing_email?: string;
  phone?: string;
  gstin?: string;
  state_code?: string;
  status?: "active" | "suspended" | "cancelled";
  max_outlets?: number;
  max_devices?: number;
  settings?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Outlet {
  id: string;
  organization_id: string;
  name: string;
  code: string;
  city: string;
  address: string;
  phone: string;
  gstin?: string;
  state_code?: string;
  status?: "active" | "inactive";
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface Subscription {
  id: string;
  organization_id: string;
  plan_id: string | null;
  plan_slug: string;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  trial_claimed?: boolean;
  trial_started_at: string;
  trial_ends_at: string;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  cancelled_at: string | null;
  cashfree_subscription_id?: string | null;
  cashfree_customer_id?: string | null;
  complimentary_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface Trial {
  id: string;
  organization_id: string;
  plan_slug: string;
  status: "active" | "expired" | "converted";
  started_at: string;
  trial_ends_at: string;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  organization_id: string;
  subscription_id: string | null;
  plan_slug: string | null;
  billing_cycle: BillingCycle | null;
  provider: string;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  cashfree_order_id?: string | null;
  cashfree_cf_order_id?: string | null;
  cashfree_payment_id?: string | null;
  cashfree_payment_session_id?: string | null;
  currency: string;
  subtotal_paise: number;
  tax_paise: number;
  amount_paise: number;
  status: "created" | "authorized" | "captured" | "failed" | "refunded";
  failure_reason: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  organization_id: string;
  payment_id: string | null;
  subscription_id: string | null;
  invoice_number: string;
  status: "draft" | "issued" | "paid" | "void";
  currency: string;
  subtotal_paise: number;
  gst_rate_percent: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  tax_paise: number;
  total_paise: number;
  buyer_name: string;
  buyer_gstin: string;
  issued_at: string;
  paid_at: string | null;
}

export interface Device {
  id: string;
  organization_id: string;
  outlet_id: string;
  user_id: string | null;
  device_identifier: string;
  device_name: string;
  platform: string;
  app_version: string;
  status: "active" | "revoked";
  last_active_at: string;
  revoked_at: string | null;
  created_at: string;
}

export interface License {
  id: string;
  organization_id: string;
  subscription_id: string | null;
  entitlement_type: "trial" | "paid" | "complimentary";
  status: "active" | "grace" | "expired" | "revoked";
  max_outlets: number;
  max_devices: number;
  offline_validity_hours: number;
  grace_period_days: number;
  issued_at: string;
  expires_at: string;
  key_id: string;
}

export interface AppVersion {
  id: string;
  version: string;
  channel: "stable" | "beta";
  platform: "pwa" | "web";
  release_notes: string;
  changelog: string[];
  min_supported_version: string;
  is_current: boolean;
  published_at: string;
}

export interface SupportTicket {
  id: string;
  organization_id: string | null;
  user_id: string | null;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  priority: "low" | "normal" | "high" | "urgent";
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_user_id: string | null;
  organization_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface OrganizationMember {
  organization_id: string;
  user_id: string;
  role: OrgRole;
  status: "active" | "invited" | "disabled";
  created_at: string;
}

export interface StaffInvitation {
  id: string;
  organization_id: string;
  outlet_id: string | null;
  email: string;
  full_name: string;
  role: Exclude<OrgRole, "owner">;
  status: "pending" | "accepted" | "revoked";
  invited_by: string | null;
  created_at: string;
  updated_at: string;
}

export type SoftwareDownloadEventType =
  | "pwa_install"
  | "app_launch"
  | "installer_download"
  | "device_activated";

export interface SoftwareDownload {
  id: string;
  user_id: string | null;
  organization_id: string | null;
  email: string;
  full_name: string;
  organization_name: string;
  event_type: SoftwareDownloadEventType;
  platform: string;
  app_version: string;
  source_page: string;
  user_agent: string;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}
