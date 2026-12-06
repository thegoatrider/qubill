-- Allow authenticated organization owners/admins to claim their 45-day free trial
-- atomically via RPC even when SUPABASE_SERVICE_ROLE_KEY is not configured on the server.

create or replace function public.claim_free_trial(p_organization_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sub record;
  v_now timestamptz := now();
  v_trial_end timestamptz := v_now + interval '45 days';
begin
  if not private.is_org_owner(p_organization_id) then
    return jsonb_build_object(
      'ok', false,
      'code', 'forbidden',
      'error', 'Forbidden'
    );
  end if;

  select id, status, trial_claimed, trial_ends_at
  into v_sub
  from public.subscriptions
  where organization_id = p_organization_id
  limit 1;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'not_found',
      'error', 'Subscription record not found.'
    );
  end if;

  if v_sub.status in ('active', 'complimentary') then
    return jsonb_build_object(
      'ok', true,
      'alreadyActive', true
    );
  end if;

  if coalesce(v_sub.trial_claimed, false) then
    if v_sub.trial_ends_at is not null and v_sub.trial_ends_at <= v_now then
      return jsonb_build_object(
        'ok', false,
        'code', 'expired',
        'error', 'Your 45-day free trial has already been used and has ended. Please choose a plan to continue.'
      );
    end if;

    return jsonb_build_object(
      'ok', true,
      'alreadyClaimed', true,
      'trialEndsAt', v_sub.trial_ends_at
    );
  end if;

  update public.subscriptions
  set
    status = 'trialing',
    trial_claimed = true,
    trial_started_at = v_now,
    trial_ends_at = v_trial_end,
    current_period_start = v_now,
    current_period_end = v_trial_end
  where id = v_sub.id;

  update public.trials
  set
    status = 'active',
    started_at = v_now,
    trial_ends_at = v_trial_end
  where organization_id = p_organization_id;

  update public.licenses
  set
    entitlement_type = 'trial',
    status = 'active',
    grace_period_days = 0,
    issued_at = v_now,
    expires_at = v_trial_end
  where organization_id = p_organization_id;

  return jsonb_build_object(
    'ok', true,
    'trialStartedAt', v_now,
    'trialEndsAt', v_trial_end,
    'daysRemaining', 45
  );
end;
$$;

revoke all on function public.claim_free_trial(uuid) from public;
grant execute on function public.claim_free_trial(uuid) to authenticated;
