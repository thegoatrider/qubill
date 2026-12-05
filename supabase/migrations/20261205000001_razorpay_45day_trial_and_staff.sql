-- Phase 9: 45-Day Free Trial, Razorpay Defaults, and Role-Based Staff Invitations
-- Strictly additive & non-destructive.

-- ---------------------------------------------------------------------------
-- 1. Set 45-day free trial across plans, trials, subscriptions, and licenses
-- ---------------------------------------------------------------------------
update public.plans set trial_days = 45;

alter table public.trials
  alter column trial_ends_at set default (now() + interval '45 days');

alter table public.subscriptions
  alter column trial_ends_at set default (now() + interval '45 days'),
  alter column current_period_end set default (now() + interval '45 days'),
  add column if not exists trial_claimed boolean not null default false;

alter table public.licenses
  alter column grace_period_days set default 0,
  alter column expires_at set default (now() + interval '45 days');

alter table public.payments
  alter column provider set default 'razorpay';

alter table public.webhook_events
  alter column provider set default 'razorpay';

-- ---------------------------------------------------------------------------
-- 2. Role-Based Staff Invitations (owner/admin invite manager/cashier/kitchen/staff)
-- ---------------------------------------------------------------------------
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
  add constraint organization_members_role_check
  check (role in ('owner', 'admin', 'manager', 'cashier', 'kitchen', 'staff'));

create table if not exists public.staff_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  outlet_id uuid references public.outlets(id) on delete set null,
  email text not null check (char_length(trim(email)) > 0),
  full_name text not null default '',
  role text not null default 'cashier' check (role in ('admin', 'manager', 'cashier', 'kitchen', 'staff')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, email)
);

create index if not exists idx_staff_invitations_org_id
  on public.staff_invitations(organization_id);

create index if not exists idx_staff_invitations_email
  on public.staff_invitations(lower(email));

drop trigger if exists trg_staff_invitations_updated_at on public.staff_invitations;
create trigger trg_staff_invitations_updated_at
  before update on public.staff_invitations
  for each row execute function private.set_updated_at();

alter table public.staff_invitations enable row level security;

drop policy if exists staff_invitations_select_member on public.staff_invitations;
create policy staff_invitations_select_member
  on public.staff_invitations
  for select
  to authenticated
  using (private.is_org_member(organization_id) or private.is_platform_admin());

drop policy if exists staff_invitations_insert_owner on public.staff_invitations;
create policy staff_invitations_insert_owner
  on public.staff_invitations
  for insert
  to authenticated
  with check (private.is_org_owner(organization_id));

drop policy if exists staff_invitations_update_owner on public.staff_invitations;
create policy staff_invitations_update_owner
  on public.staff_invitations
  for update
  to authenticated
  using (private.is_org_owner(organization_id))
  with check (private.is_org_owner(organization_id));

drop policy if exists staff_invitations_delete_owner on public.staff_invitations;
create policy staff_invitations_delete_owner
  on public.staff_invitations
  for delete
  to authenticated
  using (private.is_org_owner(organization_id));

grant select, insert, update, delete on public.staff_invitations to authenticated;

-- Allow org owners/admins to view profiles of members in their own organization
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self
  on public.profiles
  for select
  to authenticated
  using (
    id = (select auth.uid())
    or private.is_platform_admin()
    or exists (
      select 1
      from public.organization_members om1
      join public.organization_members om2
        on om1.organization_id = om2.organization_id
      where om1.user_id = (select auth.uid())
        and om1.status = 'active'
        and om2.user_id = public.profiles.id
    )
  );

-- ---------------------------------------------------------------------------
-- 3. Update onboarding provisioner: 45-day trial + auto-join staff invites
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
  v_invite record;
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

  -- Check if user already belongs to an organization
  select om.organization_id
    into v_org_id
    from public.organization_members om
   where om.user_id = p_user_id
   order by om.created_at asc
   limit 1;

  if v_org_id is not null then
    return v_org_id;
  end if;

  -- Check if user has a pending staff invitation by email
  if coalesce(trim(p_email), '') <> '' then
    select id, organization_id, role, full_name
      into v_invite
      from public.staff_invitations
     where lower(email) = lower(trim(p_email))
       and status = 'pending'
     order by created_at asc
     limit 1;

    if v_invite.id is not null then
      insert into public.organization_members (organization_id, user_id, role, status)
      values (v_invite.organization_id, p_user_id, v_invite.role, 'active')
      on conflict (organization_id, user_id) do update set
        role = excluded.role,
        status = 'active';

      update public.staff_invitations
         set status = 'accepted'
       where id = v_invite.id;

      if v_full_name = '' and coalesce(v_invite.full_name, '') <> '' then
        update public.profiles
           set full_name = v_invite.full_name
         where id = p_user_id;
      end if;

      return v_invite.organization_id;
    end if;
  end if;

  -- Pick valid plan (45-day trial default)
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

  v_trial_end := v_now + make_interval(days => coalesce(v_plan.trial_days, 45));

  -- 2. Create organization + owner membership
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

  -- 3. Create primary outlet
  v_outlet_name := nullif(trim(coalesce(p_meta->>'outlet_name', '')), '');
  if v_outlet_name is null then
    v_outlet_name := 'Main Outlet';
  end if;
  v_outlet_city := trim(coalesce(p_meta->>'outlet_city', ''));

  insert into public.outlets (organization_id, name, code, city, phone, is_primary, status)
  values (v_org_id, v_outlet_name, 'OUT-001', v_outlet_city, v_phone, true, 'active')
  on conflict (organization_id, code) do nothing;

  -- 4. Create 45-day trial subscription (unclaimed until customer clicks "Claim Your 45-Day Free Trial" or pays)
  insert into public.subscriptions (
    organization_id,
    plan_id,
    plan_slug,
    billing_cycle,
    status,
    trial_claimed,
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
    false,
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

  insert into public.trials (organization_id, plan_slug, status, started_at, trial_ends_at)
  values (v_org_id, coalesce(v_plan.slug, 'growth'), 'active', v_now, v_trial_end)
  on conflict (organization_id) do nothing;

  -- 5. Create trial license (0 grace days: payment wall enforces immediately after 45 days)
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
    0,
    v_now,
    v_trial_end
  )
  on conflict (organization_id) do nothing;

  return v_org_id;
end;
$$;

revoke all on function private.provision_user_records(uuid, text, jsonb) from public;
