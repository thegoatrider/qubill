-- Manual per-user subscription management
-- Status is stored for record-keeping/defaults and always computed from expires_at at read time.

create table if not exists public.manual_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  plan_name text not null,
  status text not null default 'none' check (status in ('none', 'trial', 'active', 'expired')),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0),
  payment_method text not null default 'other' check (payment_method in ('UPI', 'cash', 'bank', 'other')),
  note text not null default '',
  activated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_manual_subscriptions_user_id on public.manual_subscriptions(user_id);
create index if not exists idx_manual_subscriptions_expires_at on public.manual_subscriptions(expires_at);

drop trigger if exists trg_manual_subscriptions_updated_at on public.manual_subscriptions;
create trigger trg_manual_subscriptions_updated_at
  before update on public.manual_subscriptions
  for each row execute function private.set_updated_at();

alter table public.manual_subscriptions enable row level security;

drop policy if exists manual_subscriptions_select_own_or_admin on public.manual_subscriptions;
create policy manual_subscriptions_select_own_or_admin
  on public.manual_subscriptions
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or private.is_platform_admin()
  );

drop policy if exists manual_subscriptions_admin_all on public.manual_subscriptions;
create policy manual_subscriptions_admin_all
  on public.manual_subscriptions
  for all
  to authenticated
  using (private.is_platform_admin())
  with check (private.is_platform_admin());

grant select, insert, update, delete on public.manual_subscriptions to authenticated;
