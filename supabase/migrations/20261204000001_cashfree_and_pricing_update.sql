-- Phase 7b: Update Qubill plan pricing (₹799/mo base) and add Cashfree Payments columns
-- Strictly additive & non-destructive.

-- 1. Update plan pricing proportional to ₹799/month base (10% quarterly / 20% annual discount)
update public.plans
set
  monthly_price = 799,
  quarterly_price = 2157,
  annual_price = 7668
where slug = 'starter';

update public.plans
set
  monthly_price = 1499,
  quarterly_price = 4047,
  annual_price = 14388
where slug = 'growth';

update public.plans
set
  monthly_price = 2799,
  quarterly_price = 7557,
  annual_price = 26868
where slug = 'business';

-- 2. Additive Cashfree Payments columns on plans, subscriptions, payments, and webhook_events
alter table public.plans
  add column if not exists cashfree_plan_id_monthly text,
  add column if not exists cashfree_plan_id_quarterly text,
  add column if not exists cashfree_plan_id_annual text;

alter table public.subscriptions
  add column if not exists cashfree_subscription_id text unique,
  add column if not exists cashfree_customer_id text;

alter table public.payments
  alter column provider set default 'cashfree',
  add column if not exists cashfree_order_id text unique,
  add column if not exists cashfree_cf_order_id text,
  add column if not exists cashfree_payment_id text unique,
  add column if not exists cashfree_payment_session_id text;

alter table public.webhook_events
  alter column provider set default 'cashfree';
