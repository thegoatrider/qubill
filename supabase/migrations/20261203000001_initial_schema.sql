-- Initial schema for billing-platform
-- Region target: ap-south-1 (Mumbai)
-- Tables: plans, organizations, organization_members, outlets, trials
-- Includes strict organization-scoped RLS (helpers isolated in non-exposed `private` schema)
-- and atomic owner onboarding trigger.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Utility trigger function for updated_at (immutable search_path)
-- ---------------------------------------------------------------------------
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
-- 1. Plans (publicly readable pricing catalog, placeholder prices in INR)
-- ---------------------------------------------------------------------------
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text not null default '',
  currency text not null default 'INR',
  monthly_price integer not null check (monthly_price >= 0),
  quarterly_price integer not null check (quarterly_price >= 0),
  annual_price integer not null check (annual_price >= 0),
  features jsonb not null default '[]'::jsonb,
  is_popular boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_plans_updated_at on public.plans;
create trigger trg_plans_updated_at
  before update on public.plans
  for each row execute function private.set_updated_at();

-- Seed placeholder plans idempotently
insert into public.plans (
  slug,
  name,
  tagline,
  currency,
  monthly_price,
  quarterly_price,
  annual_price,
  features,
  is_popular,
  is_active,
  sort_order
)
values
  (
    'starter',
    'Starter',
    'For single-counter shops getting off paper bills.',
    'INR',
    499,
    1347,
    4788,
    '[
      "1 outlet & 2 staff logins",
      "Unlimited GST & non-GST invoices",
      "Thermal & WhatsApp receipt sharing",
      "Daily sales & tax summary"
    ]'::jsonb,
    false,
    true,
    1
  ),
  (
    'growth',
    'Growth',
    'Built for busy retail stores, cafes, and QSR outlets.',
    'INR',
    999,
    2697,
    9588,
    '[
      "Up to 3 outlets & 10 staff logins",
      "Fast barcode & touch POS billing",
      "Low-stock alerts & inventory sync",
      "Offline-ready desktop & mobile app",
      "Priority WhatsApp support"
    ]'::jsonb,
    true,
    true,
    2
  ),
  (
    'business',
    'Business',
    'For multi-outlet chains needing centralized visibility.',
    'INR',
    1999,
    5397,
    19188,
    '[
      "Unlimited outlets & role-based staff",
      "Consolidated multi-outlet reports",
      "Custom invoice branding & templates",
      "Dedicated onboarding assistance"
    ]'::jsonb,
    false,
    true,
    3
  )
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Organizations
-- ---------------------------------------------------------------------------
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_organizations_owner_id
  on public.organizations(owner_id);

drop trigger if exists trg_organizations_updated_at on public.organizations;
create trigger trg_organizations_updated_at
  before update on public.organizations
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Organization Members (RBAC foundation for org-scoped RLS)
-- ---------------------------------------------------------------------------
create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'manager', 'staff')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index if not exists idx_organization_members_user_id
  on public.organization_members(user_id);

-- ---------------------------------------------------------------------------
-- 4. Outlets
-- ---------------------------------------------------------------------------
create table if not exists public.outlets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  code text not null check (char_length(trim(code)) > 0),
  city text not null default '',
  address text not null default '',
  phone text not null default '',
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, code)
);

create index if not exists idx_outlets_organization_id
  on public.outlets(organization_id);

drop trigger if exists trg_outlets_updated_at on public.outlets;
create trigger trg_outlets_updated_at
  before update on public.outlets
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Trials (60-day trial created automatically at account signup)
-- ---------------------------------------------------------------------------
create table if not exists public.trials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_slug text not null default 'growth' references public.plans(slug),
  status text not null default 'active' check (status in ('active', 'expired', 'converted')),
  started_at timestamptz not null default now(),
  trial_ends_at timestamptz not null default (now() + interval '60 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (trial_ends_at > started_at)
);

create index if not exists idx_trials_plan_slug
  on public.trials(plan_slug);

drop trigger if exists trg_trials_updated_at on public.trials;
create trigger trg_trials_updated_at
  before update on public.trials
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row-Level Security Helpers (kept in non-exposed `private` schema)
-- ---------------------------------------------------------------------------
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
      and role = 'owner'
  );
$$;

revoke all on function private.is_org_member(uuid) from public;
grant execute on function private.is_org_member(uuid) to authenticated;

revoke all on function private.is_org_owner(uuid) from public;
grant execute on function private.is_org_owner(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Enable Row-Level Security on ALL exposed tables
-- ---------------------------------------------------------------------------
alter table public.plans enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.outlets enable row level security;
alter table public.trials enable row level security;

-- Plans: readable by anyone when active; immutable from client roles
drop policy if exists plans_select_active on public.plans;
create policy plans_select_active
  on public.plans
  for select
  to anon, authenticated
  using (is_active = true);

-- Organizations: visible to members, updatable by owners only
drop policy if exists organizations_select_member on public.organizations;
create policy organizations_select_member
  on public.organizations
  for select
  to authenticated
  using (private.is_org_member(id));

drop policy if exists organizations_update_owner on public.organizations;
create policy organizations_update_owner
  on public.organizations
  for update
  to authenticated
  using (private.is_org_owner(id))
  with check (private.is_org_owner(id));

-- Organization members: visible to members of the same org; managed server-side
drop policy if exists organization_members_select_member on public.organization_members;
create policy organization_members_select_member
  on public.organization_members
  for select
  to authenticated
  using (user_id = (select auth.uid()) or private.is_org_member(organization_id));

-- Outlets: scoped strictly to the member's organization
drop policy if exists outlets_select_member on public.outlets;
create policy outlets_select_member
  on public.outlets
  for select
  to authenticated
  using (private.is_org_member(organization_id));

drop policy if exists outlets_insert_owner on public.outlets;
create policy outlets_insert_owner
  on public.outlets
  for insert
  to authenticated
  with check (private.is_org_owner(organization_id));

drop policy if exists outlets_update_owner on public.outlets;
create policy outlets_update_owner
  on public.outlets
  for update
  to authenticated
  using (private.is_org_owner(organization_id))
  with check (private.is_org_owner(organization_id));

drop policy if exists outlets_delete_owner on public.outlets;
create policy outlets_delete_owner
  on public.outlets
  for delete
  to authenticated
  using (private.is_org_owner(organization_id) and is_primary = false);

-- Trials: readable by members of the owning org; immutable from client roles
drop policy if exists trials_select_member on public.trials;
create policy trials_select_member
  on public.trials
  for select
  to authenticated
  using (private.is_org_member(organization_id));

-- ---------------------------------------------------------------------------
-- Atomic onboarding trigger: creates organization, owner membership, primary
-- outlet, and 60-day trial whenever a new auth.users account is created.
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org_id uuid;
  v_org_name text;
  v_outlet_name text;
  v_outlet_city text;
  v_plan_slug text;
begin
  v_org_name := nullif(trim(coalesce(new.raw_user_meta_data->>'organization_name', '')), '');
  if v_org_name is null then
    v_org_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'My Business') || ' Organization';
  end if;

  v_outlet_name := nullif(trim(coalesce(new.raw_user_meta_data->>'outlet_name', '')), '');
  if v_outlet_name is null then
    v_outlet_name := 'Main Outlet';
  end if;

  v_outlet_city := trim(coalesce(new.raw_user_meta_data->>'outlet_city', ''));

  v_plan_slug := nullif(trim(coalesce(new.raw_user_meta_data->>'plan_slug', '')), '');
  if v_plan_slug is null or not exists (
    select 1 from public.plans where slug = v_plan_slug and is_active = true
  ) then
    select slug
      into v_plan_slug
      from public.plans
     where is_active = true
     order by is_popular desc, sort_order asc
     limit 1;
  end if;

  insert into public.organizations (owner_id, name)
  values (new.id, v_org_name)
  returning id into v_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org_id, new.id, 'owner');

  insert into public.outlets (organization_id, name, code, city, is_primary)
  values (v_org_id, v_outlet_name, 'OUT-001', v_outlet_city, true);

  insert into public.trials (organization_id, plan_slug, status, started_at, trial_ends_at)
  values (v_org_id, coalesce(v_plan_slug, 'growth'), 'active', now(), now() + interval '60 days');

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();
