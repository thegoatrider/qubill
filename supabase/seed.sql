-- Idempotent seed script for placeholder pricing plans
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
    799,
    2157,
    7668,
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
    1499,
    4047,
    14388,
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
    2799,
    7557,
    26868,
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
on conflict (slug) do update set
  name = excluded.name,
  tagline = excluded.tagline,
  currency = excluded.currency,
  monthly_price = excluded.monthly_price,
  quarterly_price = excluded.quarterly_price,
  annual_price = excluded.annual_price,
  features = excluded.features,
  is_popular = excluded.is_popular,
  is_active = excluded.is_active,
  sort_order = excluded.sort_order;
