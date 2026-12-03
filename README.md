# billing-platform

Foundation of our multi-tenant billing-software platform built with **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (`ap-south-1`)**. Mobile-first, fast, and strictly env-var configured (zero hardcoded secrets).

## What's Included

1. **Marketing Landing Page (`/`)**
   - Configurable product name, tagline, support email, and WhatsApp link via environment variables.
   - Mobile-first hero with **"Start 2-month free trial"** CTA and **WhatsApp** CTA (inline + floating).
   - Feature overview grid & accessible `<details>` FAQ accordion.
   - **Pricing section** with **Monthly / Quarterly / Annual** toggle driven by the Supabase `public.plans` table (placeholder INR prices).
   - Legal stub pages: [`/terms`](/terms), [`/privacy`](/privacy), [`/refund-policy`](/refund-policy).
2. **Auth & Automatic Onboarding (`/signup`, `/login`)**
   - Email OTP verification + password signup (`signUp` → 6-digit `verifyOtp`).
   - Email + password login with inline unverified-OTP recovery.
   - Atomic Postgres trigger (`on_auth_user_created`) automatically provisions:
     - `organizations` (owner record)
     - `organization_members` (`owner` role)
     - `outlets` (primary outlet `OUT-001`)
     - `trials` (`status = 'active'`, `trial_ends_at = now() + interval '60 days'`)
3. **Owner Dashboard (`/dashboard`)**
   - Protected via Next.js proxy session refresh (`src/proxy.ts`) + server-side `auth.getUser()` check.
   - Shows **trial status & days left** (progress bar, start/end dates, selected plan).
   - Shows **outlet details** with inline RLS-protected editing.
   - Shows placeholder **"Download / install POS"** card.
4. **Row-Level Security & Negative Tests**
   - RLS enabled on `plans`, `organizations`, `organization_members`, `outlets`, and `trials`.
   - Automated negative test suite (`tests/rls.test.ts`) proving cross-org reads, updates, inserts, trial tampering, and unauthenticated tenant reads are all blocked.

## Defaults Chosen

| Area | Default | Where to Change |
| --- | --- | --- |
| Product name | `CounterOS` | `NEXT_PUBLIC_APP_NAME` |
| Region | `ap-south-1` (AWS Mumbai) | Supabase project creation |
| Currency & placeholder pricing | INR (`₹499`, `₹999`, `₹1,999`/mo; 10% quarterly / 20% annual discount) | `public.plans` table (`supabase/seed.sql`) |
| Trial length | 60 days (`now() + interval '60 days'`) | `supabase/migrations/20261203000001_initial_schema.sql` |
| WhatsApp number | Placeholder `919999999999` | `NEXT_PUBLIC_WHATSAPP_NUMBER` |
| Email verification | Supabase built-in Email OTP (`{{ .Token }}`) | Supabase Auth → Email Templates → Confirm signup |
| Test runner | Node 24 native `node --test` (zero extra bundler overhead) | `package.json` |

## Out of Scope (Intentionally Skipped)

- Payments & subscription checkout
- Licensing & desktop/mobile installer binaries
- Internal admin console
- Custom transactional email infrastructure (relies on Supabase Auth's built-in email OTP)

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase project values:
   ```bash
   cp .env.example .env.local
   ```
3. Run locally:
   ```bash
   npm run dev
   ```

## Supabase Project Setup (`ap-south-1`)

1. Create a **new** Supabase project in region **`ap-south-1` (South Asia / Mumbai)**.
2. Apply the migration in `supabase/migrations/20261203000001_initial_schema.sql` (this creates all tables, RLS policies, helper functions, the `on_auth_user_created` trigger, and idempotently seeds placeholder `plans`).
3. Configure **Authentication → Email Templates → Confirm signup** to include the OTP token:
   ```html
   <h2>Confirm your signup</h2>
   <p>Enter this 6-digit verification code to activate your 60-day trial:</p>
   <p style="font-size: 24px; font-weight: bold; letter-spacing: 4px;">{{ .Token }}</p>
   ```
4. Add your preview/production URLs under **Authentication → URL Configuration → Redirect URLs** (e.g. `https://<your-preview>/auth/callback`).

## Environment Variables

See [`.env.example`](./.env.example). Never commit `.env` or `.env.local`.

- `NEXT_PUBLIC_APP_NAME` — Configurable product name shown across marketing, legal, auth, and dashboard views.
- `NEXT_PUBLIC_APP_TAGLINE` — Hero subtitle.
- `NEXT_PUBLIC_SUPPORT_EMAIL` — Displayed in footer and legal pages.
- `NEXT_PUBLIC_WHATSAPP_NUMBER` — Digits-only E.164 phone number for WhatsApp CTA links.
- `NEXT_PUBLIC_WHATSAPP_MESSAGE` — Prefilled WhatsApp message.
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase publishable/anon key.
- `SUPABASE_SERVICE_ROLE_KEY` — Server/test-only key used exclusively by `npm run test:rls` to create and tear down ephemeral test tenants. Never expose to the browser.

## Verification Commands

```bash
# TypeScript check
npm run typecheck

# ESLint
npm run lint

# Production build
npm run build

# Unit tests (offline)
npm test

# Live Supabase RLS negative test suite (requires .env.local with Supabase keys)
npm run test:rls
```
