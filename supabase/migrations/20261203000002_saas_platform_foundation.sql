-- Phase 2: Additive, non-destructive multi-tenant Restaurant Billing SaaS foundation
-- Safe to apply onto an existing Supabase billing project or a fresh database.
-- NEVER drops, renames, or truncates existing tables.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Profiles (1:1 with auth.users; holds platform admin flag)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_email on public.profiles(email);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Helper for platform admin verification in RLS
create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_platform_admin = true
  );
$$;

revoke all on function private.is_platform_admin() from public;
grant execute on function private.is_platform_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Safely extend plans, organizations, organization_members, outlets
-- ---------------------------------------------------------------------------
alter table public.plans
  add column if not exists max_outlets integer not null default 1 check (max_outlets >= 1),
  add column if not exists max_devices integer not null default 2 check (max_devices >= 1),
  add column if not exists trial_days integer not null default 60 check (trial_days >= 0),
  add column if not exists gst_rate_percent numeric(5,2) not null default 18.00,
  add column if not exists razorpay_plan_id_monthly text,
  add column if not exists razorpay_plan_id_quarterly text,
  add column if not exists razorpay_plan_id_annual text;

update public.plans set max_outlets = 1, max_devices = 2 where slug = 'starter';
update public.plans set max_outlets = 3, max_devices = 6 where slug = 'growth';
update public.plans set max_outlets = 25, max_devices = 50 where slug = 'business';

alter table public.organizations
  add column if not exists slug text,
  add column if not exists billing_email text not null default '',
  add column if not exists phone text not null default '',
  add column if not exists gstin text not null default '',
  add column if not exists state_code text not null default '29',
  add column if not exists status text not null default 'active' check (status in ('active', 'suspended', 'cancelled')),
  add column if not exists max_outlets integer not null default 3 check (max_outlets >= 1),
  add column if not exists max_devices integer not null default 6 check (max_devices >= 1),
  add column if not exists settings jsonb not null default '{"currency":"INR","gst_enabled":true,"offline_grace_days":7}'::jsonb;

create unique index if not exists idx_organizations_slug
  on public.organizations(slug)
  where slug is not null;

-- Expand organization_members roles & status non-destructively
do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.organization_members'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%role%';
  if v_constraint is not null then
    execute format('alter table public.organization_members drop constraint %I', v_constraint);
  end if;
end $$;

alter table public.organization_members
  add column if not exists status text not null default 'active' check (status in ('active', 'invited', 'disabled'));

alter table public.organization_members
  add constraint organization_members_role_check
  check (role in ('owner', 'admin', 'manager', 'cashier', 'staff'));

alter table public.outlets
  add column if not exists status text not null default 'active' check (status in ('active', 'inactive')),
  add column if not exists gstin text not null default '',
  add column if not exists state_code text not null default '',
  add column if not exists timezone text not null default 'Asia/Kolkata',
  add column if not exists settings jsonb not null default '{}'::jsonb;

-- Update org helper functions to require active membership
create or replace function private.is_org_member(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.organization_members
    where organization_id = p_org_id
      and user_id = (select auth.uid())
      and status = 'active'
  );
$$;

create or replace function private.is_org_owner(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1
    from public.organization_members
    where organization_id = p_org_id
      and user_id = (select auth.uid())
      and role in ('owner', 'admin')
      and status = 'active'
  );
$$;

revoke all on function private.is_org_member(uuid) from public;
grant execute on function private.is_org_member(uuid) to authenticated;

revoke all on function private.is_org_owner(uuid) from public;
grant execute on function private.is_org_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Subscriptions (authoritative trial + paid subscription lifecycle)
-- ---------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_id uuid references public.plans(id),
  plan_slug text not null default 'growth' references public.plans(slug),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'quarterly', 'annual')),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'cancelled', 'expired', 'complimentary')),
  trial_started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '60 days'),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default (now() + interval '60 days'),
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  razorpay_subscription_id text unique,
  razorpay_customer_id text,
  complimentary_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (trial_ends_at > trial_started_at)
);

create index if not exists idx_subscriptions_status on public.subscriptions(status);
create index if not exists idx_subscriptions_plan_slug on public.subscriptions(plan_slug);
create index if not exists idx_subscriptions_trial_ends_at on public.subscriptions(trial_ends_at);

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Payments & Webhook Events (idempotent Razorpay audit trail)
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  plan_slug text references public.plans(slug),
  billing_cycle text check (billing_cycle in ('monthly', 'quarterly', 'annual')),
  provider text not null default 'razorpay',
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  currency text not null default 'INR',
  subtotal_paise integer not null default 0 check (subtotal_paise >= 0),
  tax_paise integer not null default 0 check (tax_paise >= 0),
  amount_paise integer not null check (amount_paise >= 0),
  status text not null default 'created' check (status in ('created', 'authorized', 'captured', 'failed', 'refunded')),
  failure_reason text,
  webhook_event_id text,
  paid_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payments_organization_id on public.payments(organization_id);
create index if not exists idx_payments_subscription_id on public.payments(subscription_id);

drop trigger if exists trg_payments_updated_at on public.payments;
create trigger trg_payments_updated_at
  before update on public.payments
  for each row execute function private.set_updated_at();

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay',
  event_id text not null unique,
  event_type text not null,
  status text not null default 'processed' check (status in ('processed', 'ignored', 'failed')),
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Invoices (GST-ready SaaS subscription invoices)
-- ---------------------------------------------------------------------------
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  payment_id uuid unique references public.payments(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  invoice_number text not null unique,
  status text not null default 'paid' check (status in ('draft', 'issued', 'paid', 'void')),
  currency text not null default 'INR',
  subtotal_paise integer not null default 0 check (subtotal_paise >= 0),
  gst_rate_percent numeric(5,2) not null default 18.00,
  cgst_paise integer not null default 0 check (cgst_paise >= 0),
  sgst_paise integer not null default 0 check (sgst_paise >= 0),
  igst_paise integer not null default 0 check (igst_paise >= 0),
  tax_paise integer not null default 0 check (tax_paise >= 0),
  total_paise integer not null default 0 check (total_paise >= 0),
  buyer_name text not null default '',
  buyer_gstin text not null default '',
  line_items jsonb not null default '[]'::jsonb,
  issued_at timestamptz not null default now(),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_invoices_organization_id on public.invoices(organization_id);

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at
  before update on public.invoices
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Devices, Licenses, and License Activations
-- ---------------------------------------------------------------------------
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  device_identifier text not null check (char_length(trim(device_identifier)) > 0),
  device_name text not null check (char_length(trim(device_name)) > 0),
  platform text not null default 'pwa',
  app_version text not null default '1.0.0',
  status text not null default 'active' check (status in ('active', 'revoked')),
  last_active_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, device_identifier)
);

create index if not exists idx_devices_organization_id on public.devices(organization_id);
create index if not exists idx_devices_outlet_id on public.devices(outlet_id);

drop trigger if exists trg_devices_updated_at on public.devices;
create trigger trg_devices_updated_at
  before update on public.devices
  for each row execute function private.set_updated_at();

create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  entitlement_type text not null default 'trial' check (entitlement_type in ('trial', 'paid', 'complimentary')),
  status text not null default 'active' check (status in ('active', 'grace', 'expired', 'revoked')),
  max_outlets integer not null default 3 check (max_outlets >= 1),
  max_devices integer not null default 6 check (max_devices >= 1),
  offline_validity_hours integer not null default 168 check (offline_validity_hours >= 24),
  grace_period_days integer not null default 7 check (grace_period_days >= 0),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '60 days'),
  signed_token text,
  key_id text not null default 'v1',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_licenses_subscription_id on public.licenses(subscription_id);

drop trigger if exists trg_licenses_updated_at on public.licenses;
create trigger trg_licenses_updated_at
  before update on public.licenses
  for each row execute function private.set_updated_at();

create table if not exists public.license_activations (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'revoked', 'expired')),
  activated_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_verified_at timestamptz not null default now(),
  revoked_at timestamptz,
  signed_token text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (license_id, device_id)
);

create index if not exists idx_license_activations_org_id on public.license_activations(organization_id);
create index if not exists idx_license_activations_device_id on public.license_activations(device_id);

drop trigger if exists trg_license_activations_updated_at on public.license_activations;
create trigger trg_license_activations_updated_at
  before update on public.license_activations
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. App Versions (PWA release & changelog catalog)
-- ---------------------------------------------------------------------------
create table if not exists public.app_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  channel text not null default 'stable' check (channel in ('stable', 'beta')),
  platform text not null default 'pwa' check (platform in ('pwa', 'web')),
  release_notes text not null default '',
  changelog jsonb not null default '[]'::jsonb,
  min_supported_version text not null default '1.0.0',
  is_current boolean not null default false,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_app_versions_updated_at on public.app_versions;
create trigger trg_app_versions_updated_at
  before update on public.app_versions
  for each row execute function private.set_updated_at();

insert into public.app_versions (
  version,
  channel,
  platform,
  release_notes,
  changelog,
  min_supported_version,
  is_current
)
values (
  '1.0.0',
  'stable',
  'pwa',
  'Initial commercial SaaS PWA release with shared Supabase Auth, 60-day trial provisioning, and Ed25519 device licensing support.',
  '[
    "Shared Supabase Auth single-identity login",
    "Installable Progressive Web App (PWA) for Android, iOS, Windows, and macOS",
    "Multi-outlet selection & device licensing integration contract",
    "60-day trial and Razorpay subscription entitlement sync"
  ]'::jsonb,
  '1.0.0',
  true
)
on conflict (version) do nothing;

-- ---------------------------------------------------------------------------
-- 8. Support Tickets, Email Notifications, and Audit Logs
-- ---------------------------------------------------------------------------
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(trim(name)) > 0),
  email text not null check (char_length(trim(email)) > 0),
  phone text not null default '',
  subject text not null check (char_length(trim(subject)) > 0),
  message text not null check (char_length(trim(message)) > 0),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_org_id on public.support_tickets(organization_id);
create index if not exists idx_support_tickets_status on public.support_tickets(status);

drop trigger if exists trg_support_tickets_updated_at on public.support_tickets;
create trigger trg_support_tickets_updated_at
  before update on public.support_tickets
  for each row execute function private.set_updated_at();

create table if not exists public.email_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  recipient_email text not null,
  template_key text not null,
  dedupe_key text not null unique,
  subject text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  provider_message_id text,
  error_message text,
  sent_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_notifications_org_id on public.email_notifications(organization_id);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_org_id on public.audit_logs(organization_id);
create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);

-- ---------------------------------------------------------------------------
-- 9. Row-Level Security on ALL newly added tables
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.invoices enable row level security;
alter table public.devices enable row level security;
alter table public.licenses enable row level security;
alter table public.license_activations enable row level security;
alter table public.app_versions enable row level security;
alter table public.support_tickets enable row level security;
alter table public.email_notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: users read/update own profile only (cannot self-promote is_platform_admin!)
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or private.is_platform_admin());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and is_platform_admin = (
      select p.is_platform_admin from public.profiles p where p.id = (select auth.uid())
    )
  );

-- Subscriptions: read-only for org members (mutations server-side only)
drop policy if exists subscriptions_select_member on public.subscriptions;
create policy subscriptions_select_member
  on public.subscriptions
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

-- Payments: read-only for org members (mutations server-side only)
drop policy if exists payments_select_member on public.payments;
create policy payments_select_member
  on public.payments
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

-- Webhook events: strictly server/admin only (no anon/authenticated tenant access)
drop policy if exists webhook_events_select_admin on public.webhook_events;
create policy webhook_events_select_admin
  on public.webhook_events
  for select
  to authenticated
  using (private.is_platform_admin());

-- Invoices: read-only for org members
drop policy if exists invoices_select_member on public.invoices;
create policy invoices_select_member
  on public.invoices
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

-- Devices: read-only for org members (activation/revocation handled via trusted server APIs)
drop policy if exists devices_select_member on public.devices;
create policy devices_select_member
  on public.devices
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

-- Licenses: read-only for org members
drop policy if exists licenses_select_member on public.licenses;
create policy licenses_select_member
  on public.licenses
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

-- License activations: read-only for org members
drop policy if exists license_activations_select_member on public.license_activations;
create policy license_activations_select_member
  on public.license_activations
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

-- App versions: publicly readable release notes; server/admin writes only
drop policy if exists app_versions_select_public on public.app_versions;
create policy app_versions_select_public
  on public.app_versions
  for select
  to anon, authenticated
  using (true);

-- Support tickets: org members / submitter can view their own; admin sees all
drop policy if exists support_tickets_select_own on public.support_tickets;
create policy support_tickets_select_own
  on public.support_tickets
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (organization_id is not null and private.is_org_member(organization_id))
    or private.is_platform_admin()
  );

drop policy if exists support_tickets_insert_auth on public.support_tickets;
create policy support_tickets_insert_auth
  on public.support_tickets
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (organization_id is null or private.is_org_member(organization_id))
  );

-- Email notifications: admin-only read; server writes only
drop policy if exists email_notifications_select_admin on public.email_notifications;
create policy email_notifications_select_admin
  on public.email_notifications
  for select
  to authenticated
  using (private.is_platform_admin());

-- Audit logs: org owners see their org audit logs; platform admins see all; server writes only
drop policy if exists audit_logs_select_owner_or_admin on public.audit_logs;
create policy audit_logs_select_owner_or_admin
  on public.audit_logs
  for select
  to authenticated
  using (
    private.is_platform_admin()
    or (organization_id is not null and private.is_org_owner(organization_id))
  );

-- ---------------------------------------------------------------------------
-- 10. Retry-safe provisioning workflow (trigger + idempotent RPC)
-- ---------------------------------------------------------------------------
create or replace function private.provision_user_records(
  p_user_id uuid,
  p_email text,
  p_meta jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_sub_id uuid;
  v_plan record;
  v_full_name text;
  v_phone text;
  v_org_name text;
  v_outlet_name text;
  v_outlet_city text;
  v_plan_slug text;
  v_now timestamptz := now();
  v_trial_end timestamptz;
begin
  v_full_name := trim(coalesce(p_meta->>'full_name', ''));
  v_phone := trim(coalesce(p_meta->>'phone', ''));

  -- 1. Upsert profile idempotently
  insert into public.profiles (id, full_name, email, phone)
  values (p_user_id, v_full_name, coalesce(p_email, ''), v_phone)
  on conflict (id) do update set
    full_name = case when excluded.full_name <> '' then excluded.full_name else public.profiles.full_name end,
    email = case when excluded.email <> '' then excluded.email else public.profiles.email end,
    phone = case when excluded.phone <> '' then excluded.phone else public.profiles.phone end;

  -- Check if user already belongs to an organization (retry-safe!)
  select om.organization_id
    into v_org_id
    from public.organization_members om
   where om.user_id = p_user_id
   order by om.created_at asc
   limit 1;

  -- Pick valid plan
  v_plan_slug := nullif(trim(coalesce(p_meta->>'plan_slug', '')), '');
  select id, slug, max_outlets, max_devices, trial_days
    into v_plan
    from public.plans
   where is_active = true
     and (v_plan_slug is null or slug = v_plan_slug)
   order by case when slug = v_plan_slug then 0 else 1 end, is_popular desc, sort_order asc
   limit 1;

  if v_plan.slug is null then
    select id, slug, max_outlets, max_devices, trial_days
      into v_plan
      from public.plans
     where is_active = true
     order by is_popular desc, sort_order asc
     limit 1;
  end if;

  v_trial_end := v_now + make_interval(days => coalesce(v_plan.trial_days, 60));

  -- 2. Create organization + owner membership if missing
  if v_org_id is null then
    v_org_name := nullif(trim(coalesce(p_meta->>'organization_name', '')), '');
    if v_org_name is null then
      v_org_name := coalesce(nullif(v_full_name, ''), nullif(split_part(coalesce(p_email, ''), '@', 1), ''), 'My Restaurant') || ' Restaurant';
    end if;

    insert into public.organizations (
      owner_id,
      name,
      billing_email,
      phone,
      max_outlets,
      max_devices
    )
    values (
      p_user_id,
      v_org_name,
      coalesce(p_email, ''),
      v_phone,
      coalesce(v_plan.max_outlets, 3),
      coalesce(v_plan.max_devices, 6)
    )
    returning id into v_org_id;

    insert into public.organization_members (organization_id, user_id, role, status)
    values (v_org_id, p_user_id, 'owner', 'active')
    on conflict (organization_id, user_id) do nothing;
  end if;

  -- 3. Create primary outlet if missing
  if not exists (select 1 from public.outlets where organization_id = v_org_id) then
    v_outlet_name := nullif(trim(coalesce(p_meta->>'outlet_name', '')), '');
    if v_outlet_name is null then
      v_outlet_name := 'Main Outlet';
    end if;
    v_outlet_city := trim(coalesce(p_meta->>'outlet_city', ''));

    insert into public.outlets (organization_id, name, code, city, phone, is_primary, status)
    values (v_org_id, v_outlet_name, 'OUT-001', v_outlet_city, v_phone, true, 'active')
    on conflict (organization_id, code) do nothing;
  end if;

  -- 4. Create trial subscription if missing
  select id into v_sub_id
  from public.subscriptions
  where organization_id = v_org_id
  limit 1;

  if v_sub_id is null then
    insert into public.subscriptions (
      organization_id,
      plan_id,
      plan_slug,
      billing_cycle,
      status,
      trial_started_at,
      trial_ends_at,
      current_period_start,
      current_period_end
    )
    values (
      v_org_id,
      v_plan.id,
      coalesce(v_plan.slug, 'growth'),
      'monthly',
      'trialing',
      v_now,
      v_trial_end,
      v_now,
      v_trial_end
    )
    on conflict (organization_id) do nothing
    returning id into v_sub_id;

    if v_sub_id is null then
      select id into v_sub_id from public.subscriptions where organization_id = v_org_id;
    end if;
  end if;

  -- Keep legacy public.trials table synchronized for backward compatibility
  insert into public.trials (organization_id, plan_slug, status, started_at, trial_ends_at)
  values (v_org_id, coalesce(v_plan.slug, 'growth'), 'active', v_now, v_trial_end)
  on conflict (organization_id) do nothing;

  -- 5. Create trial license entitlement if missing
  insert into public.licenses (
    organization_id,
    subscription_id,
    entitlement_type,
    status,
    max_outlets,
    max_devices,
    offline_validity_hours,
    grace_period_days,
    issued_at,
    expires_at
  )
  values (
    v_org_id,
    v_sub_id,
    'trial',
    'active',
    coalesce(v_plan.max_outlets, 3),
    coalesce(v_plan.max_devices, 6),
    168,
    7,
    v_now,
    v_trial_end
  )
  on conflict (organization_id) do nothing;

  return v_org_id;
end;
$$;

revoke all on function private.provision_user_records(uuid, text, jsonb) from public;

-- Update auth.users trigger to call retry-safe provisioner
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.provision_user_records(new.id, new.email, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Idempotent RPC callable by authenticated user after email verification
create or replace function public.provision_owner_workspace()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_user record;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select id, email, raw_user_meta_data
    into v_user
    from auth.users
   where id = v_uid;

  if v_user.id is null then
    raise exception 'User record not found';
  end if;

  return private.provision_user_records(
    v_user.id,
    v_user.email,
    coalesce(v_user.raw_user_meta_data, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.provision_owner_workspace() from public;
grant execute on function public.provision_owner_workspace() to authenticated;
