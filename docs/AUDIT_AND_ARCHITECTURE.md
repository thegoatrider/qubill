# Phase 1 Audit & Platform Architecture

## 1. Existing Website Repository Audit (`billing-platform`)

Inspected `/Users/ananyapandey/Downloads/Counteros/billing-platform` prior to platform expansion:

| Area | Audited State |
| --- | --- |
| Framework & Runtime | Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Node `24.19.0` |
| Styling & UI | Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`), `lucide-react` `1.87.0` |
| Supabase Client Stack | `@supabase/supabase-js` `2.120.0`, `@supabase/ssr` `0.12.7` |
| Environment Config | `.env.example` only (no `.env` / `.env.local` bound to a live Supabase project yet) |
| Existing Auth | Email + password + 6-digit email OTP signup (`/signup`), login (`/login`), `/auth/callback`, `/auth/signout`, Next.js 16 session refresh proxy (`src/proxy.ts`) |
| Existing DB Migration | `supabase/migrations/20261203000001_initial_schema.sql` (`plans`, `organizations`, `organization_members`, `outlets`, `trials`, `private.is_org_member`, `private.is_org_owner`, `private.handle_new_user`) |
| Existing RLS Policies | Enabled on all 5 initial tables, scoped via `private.is_org_member` / `private.is_org_owner` |
| Existing Routes | `/`, `/signup`, `/login`, `/dashboard`, `/terms`, `/privacy`, `/refund-policy`, `/auth/callback`, `/auth/signout` |
| Existing Dashboard | Single-page owner overview (trial days left, primary outlet editor, placeholder download card) |
| Deployment Config | Vercel project `billing-platform` (`prj_WahwsJWRC5qVoflnytdz953xy3s1`) created in `bom1` (Mumbai), no deployment yet |
| Missing Features (Being Built) | Full multi-tenant schema (`profiles`, `subscriptions`, `payments`, `invoices`, `devices`, `licenses`, `license_activations`, `app_versions`, `support_tickets`, `email_notifications`, `audit_logs`), forgot/reset password, retry-safe provisioning, shared-auth billing-app bootstrap API, full multi-page customer dashboard, Razorpay checkout & verified webhooks, Ed25519 licensing & device APIs, role-protected `/admin` console, transactional email notifications + trial reminder cron, PWA manifest & install hub, additional marketing pages (`/features`, `/pricing`, `/about`, `/contact`, `/download`, `/faq`) |

## 2. Supabase Project & Consolidation Assessment

Audited the connected Supabase organization (`goatrider1403@gmail.com's Org`, ID `cqmoxqfdavnibsnqnlzg`, Pro plan, region `ap-south-1`):

1. **`fixystay` (`emyawufsqwdpqxnygobe`)**: Hospitality/property booking schema (`properties`, `rooms`, `bookings`, `guest_checkins`, `hub_stays`, etc.). **Not the restaurant billing application.**
2. **`fixyshift` (`tdbdszzmekokqadyzqvx`)**: Workforce/gig marketplace schema (`worker_profiles`, `employer_profiles`, `gigs`, `applications`, `wallet_ledger`). **Not the restaurant billing application.**

### Consolidation Conclusion
- **The existing restaurant billing application's source code and Supabase project reference are NOT present in this workspace or in the two inspected projects above.**
- Per architectural policy, we **do not guess** and **do not create a duplicate Auth system**.
- All platform migrations (`20261203000001_initial_schema.sql` and `20261203000002_saas_platform_foundation.sql`) are strictly **additive and non-destructive** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`). They can be applied directly to the existing restaurant billing application's Supabase project without dropping, renaming, or altering existing billing tables.
- See [`BILLING_APP_INTEGRATION_CONTRACT.md`](./BILLING_APP_INTEGRATION_CONTRACT.md) for the exact information required from the billing app team and the safe consolidation procedure.

## 3. Target Domain & Deployment Architecture

All domains are environment-driven (`src/lib/config.ts`):

| Domain / Route | Env Variable | Role |
| --- | --- | --- |
| `https://www.ourdomain.com` | `NEXT_PUBLIC_SITE_URL` | Commercial marketing site, pricing, PWA install hub |
| `https://app.ourdomain.com` | `NEXT_PUBLIC_BILLING_APP_URL` | Existing restaurant billing web app (installable PWA) |
| `https://www.ourdomain.com/dashboard` | Same Next.js app | Customer management portal (trial, Razorpay, outlets, devices, account, support) |
| `https://www.ourdomain.com/admin` | Same Next.js app | Platform administrator console (server-verified `is_platform_admin`) |
| Shared Supabase Project (`ap-south-1`) | `NEXT_PUBLIC_SUPABASE_URL` | Single Auth identity + multi-tenant Postgres + RLS |
