-- Phase 8: Software Downloads Telemetry, Platform Admin Read Policies, and Admin Demo Engine
-- Strictly additive & non-destructive.

-- ---------------------------------------------------------------------------
-- 1. Software Downloads & Install Telemetry
-- ---------------------------------------------------------------------------
create table if not exists public.software_downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  organization_id uuid references public.organizations(id) on delete set null,
  email text not null default '',
  full_name text not null default '',
  organization_name text not null default '',
  event_type text not null check (
    event_type in ('pwa_install', 'app_launch', 'installer_download', 'device_activated')
  ),
  platform text not null default 'web',
  app_version text not null default '1.0.0',
  source_page text not null default '/download',
  user_agent text not null default '',
  ip_address text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_software_downloads_user_id
  on public.software_downloads(user_id);

create index if not exists idx_software_downloads_org_id
  on public.software_downloads(organization_id);

create index if not exists idx_software_downloads_event_type
  on public.software_downloads(event_type);

create index if not exists idx_software_downloads_created_at
  on public.software_downloads(created_at desc);

alter table public.software_downloads enable row level security;

drop policy if exists software_downloads_select_own_or_admin on public.software_downloads;
create policy software_downloads_select_own_or_admin
  on public.software_downloads
  for select
  to authenticated
  using (
    private.is_platform_admin()
    or user_id = (select auth.uid())
    or (organization_id is not null and private.is_org_member(organization_id))
  );

drop policy if exists software_downloads_insert_auth on public.software_downloads;
create policy software_downloads_insert_auth
  on public.software_downloads
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (organization_id is null or private.is_org_member(organization_id))
  );

drop policy if exists software_downloads_insert_anon on public.software_downloads;
create policy software_downloads_insert_anon
  on public.software_downloads
  for insert
  to anon
  with check (
    user_id is null
    and organization_id is null
  );

grant select, insert on public.software_downloads to authenticated;
grant insert on public.software_downloads to anon;

-- ---------------------------------------------------------------------------
-- 2. Ensure Platform Admin SELECT visibility across core tenant tables
-- ---------------------------------------------------------------------------
drop policy if exists organizations_select_member on public.organizations;
create policy organizations_select_member
  on public.organizations
  for select
  to authenticated
  using (private.is_org_member(id) or private.is_platform_admin());

drop policy if exists organization_members_select_member on public.organization_members;
create policy organization_members_select_member
  on public.organization_members
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_org_member(organization_id)
    or private.is_platform_admin()
  );

drop policy if exists outlets_select_member on public.outlets;
create policy outlets_select_member
  on public.outlets
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

drop policy if exists trials_select_member on public.trials;
create policy trials_select_member
  on public.trials
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

-- ---------------------------------------------------------------------------
-- 3. Admin Demo Engine Configuration (shared credentials for Qubill Admin + Qubilling)
-- ---------------------------------------------------------------------------
create or replace function private.configure_admin_demo_engine(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user record;
  v_org_id uuid;
  v_sub_id uuid;
  v_plan_id uuid;
  v_now timestamptz := now();
  v_demo_end timestamptz := now() + interval '10 years';
begin
  select id, email, raw_user_meta_data
    into v_user
    from auth.users
   where id = p_user_id;

  if v_user.id is null then
    raise exception 'User not found';
  end if;

  -- Ensure profile + org + outlet + subscription + license exist via idempotent provisioner
  v_org_id := private.provision_user_records(
    v_user.id,
    v_user.email,
    coalesce(v_user.raw_user_meta_data, '{}'::jsonb)
      || jsonb_build_object(
        'organization_name',
        coalesce(
          nullif(trim(coalesce(v_user.raw_user_meta_data->>'organization_name', '')), ''),
          'Qubill Demo Engine'
        ),
        'outlet_name',
        coalesce(
          nullif(trim(coalesce(v_user.raw_user_meta_data->>'outlet_name', '')), ''),
          'Demo Flagship Outlet'
        ),
        'plan_slug',
        'business'
      )
  );

  -- Mark user as verified platform admin
  update public.profiles
     set is_platform_admin = true
   where id = p_user_id;

  -- Elevate demo organization limits so live sales demos never hit outlet/device caps
  update public.organizations
     set status = 'active',
         max_outlets = greatest(coalesce(max_outlets, 25), 25),
         max_devices = greatest(coalesce(max_devices, 50), 50),
         settings = coalesce(settings, '{}'::jsonb) || '{"is_demo_engine":true}'::jsonb
   where id = v_org_id;

  select id into v_plan_id from public.plans where slug = 'business' limit 1;

  -- Grant permanent complimentary subscription for Qubilling Demo Engine
  update public.subscriptions
     set plan_id = coalesce(v_plan_id, plan_id),
         plan_slug = 'business',
         status = 'complimentary',
         current_period_start = v_now,
         current_period_end = v_demo_end,
         cancel_at_period_end = false,
         cancelled_at = null,
         complimentary_reason = 'Platform Admin Demo Engine'
   where organization_id = v_org_id
   returning id into v_sub_id;

  update public.trials
     set status = 'converted'
   where organization_id = v_org_id;

  update public.licenses
     set subscription_id = coalesce(v_sub_id, subscription_id),
         entitlement_type = 'complimentary',
         status = 'active',
         max_outlets = greatest(coalesce(max_outlets, 25), 25),
         max_devices = greatest(coalesce(max_devices, 50), 50),
         offline_validity_hours = 720,
         grace_period_days = 30,
         issued_at = v_now,
         expires_at = v_demo_end,
         metadata = coalesce(metadata, '{}'::jsonb) || '{"is_demo_engine":true}'::jsonb
   where organization_id = v_org_id;

  return v_org_id;
end;
$$;

revoke all on function private.configure_admin_demo_engine(uuid) from public;

-- Callable only by an already-verified platform admin to ensure/refresh their Demo Engine
create or replace function public.ensure_admin_demo_engine()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not private.is_platform_admin() then
    raise exception 'Platform administrator access required';
  end if;

  return private.configure_admin_demo_engine(v_uid);
end;
$$;

revoke all on function public.ensure_admin_demo_engine() from public;
grant execute on function public.ensure_admin_demo_engine() to authenticated;
