-- Revamp: Razorpay-only automatic subscriptions (no free trial, no manual activation)
-- New signups start with an inactive/expired subscription & license until Razorpay payment is verified.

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
  v_trial_end timestamptz := v_now + interval '1 second';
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

  -- Pick selected or default plan (used for display until paid via Razorpay)
  v_plan_slug := nullif(trim(coalesce(p_meta->>'plan_slug', '')), '');
  select id, slug, max_outlets, max_devices
    into v_plan
    from public.plans
   where is_active = true
     and (v_plan_slug is null or slug = v_plan_slug)
   order by case when slug = v_plan_slug then 0 else 1 end, is_popular desc, sort_order asc
   limit 1;

  if v_plan.slug is null then
    select id, slug, max_outlets, max_devices
      into v_plan
      from public.plans
     where is_active = true
     order by is_popular desc, sort_order asc
     limit 1;
  end if;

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

  -- 4. Create unpaid/expired subscription record (activated only after Razorpay verification)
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
    'expired',
    false,
    v_now,
    v_trial_end,
    v_now,
    v_now
  )
  on conflict (organization_id) do nothing
  returning id into v_sub_id;

  if v_sub_id is null then
    select id into v_sub_id from public.subscriptions where organization_id = v_org_id;
  end if;

  -- 5. Create inactive/expired license (activated only after Razorpay verification)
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
    'paid',
    'expired',
    coalesce(v_plan.max_outlets, 3),
    coalesce(v_plan.max_devices, 6),
    168,
    0,
    v_now,
    v_now
  )
  on conflict (organization_id) do nothing;

  return v_org_id;
end;
$$;

revoke all on function private.provision_user_records(uuid, text, jsonb) from public;
