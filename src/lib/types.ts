export type BillingCycle = "monthly" | "quarterly" | "annual";

export interface Plan {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  currency: string;
  monthly_price: number;
  quarterly_price: number;
  annual_price: number;
  features: string[];
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface Organization {
  id: string;
  owner_id: string;
  name: string;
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
  is_primary: boolean;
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
