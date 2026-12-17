-- Remove monthly billing from active plans and add 6-month (semi_annual) cycle
-- Updates Starter plan to ₹1,699 (quarterly), ₹3,199 (6 months), ₹6,499 (yearly).

alter table public.plans
  add column if not exists semi_annual_price integer not null default 0 check (semi_annual_price >= 0);

update public.plans
set
  quarterly_price = 1699,
  semi_annual_price = 3199,
  annual_price = 6499
where slug = 'starter';

update public.plans
set
  semi_annual_price = 7499
where slug = 'growth' and semi_annual_price = 0;

update public.plans
set
  semi_annual_price = 13999
where slug = 'business' and semi_annual_price = 0;

alter table public.subscriptions
  drop constraint if exists subscriptions_billing_cycle_check;

alter table public.subscriptions
  add constraint subscriptions_billing_cycle_check
  check (billing_cycle in ('monthly', 'quarterly', 'semi_annual', 'annual'));

alter table public.subscriptions
  alter column billing_cycle set default 'quarterly';

alter table public.payments
  drop constraint if exists payments_billing_cycle_check;

alter table public.payments
  add constraint payments_billing_cycle_check
  check (billing_cycle in ('monthly', 'quarterly', 'semi_annual', 'annual'));
