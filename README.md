# Qubill — Commercial Restaurant Billing SaaS Platform

Complete commercial SaaS website, centralized platform backend, customer management portal, licensing & payment APIs, and role-protected administration console built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS + Supabase + Cashfree Payments + Ed25519 Licensing**.

Designed for **one shared Supabase Auth identity, one multi-tenant Postgres database, and thousands of independent restaurant organizations** alongside the existing restaurant billing web application (`app.ourdomain.com`).

---

## Architecture & Key Documents

- [Phase 1 Audit & Architecture](./docs/AUDIT_AND_ARCHITECTURE.md)
- [Billing App Shared-Auth & Licensing Integration Contract](./docs/BILLING_APP_INTEGRATION_CONTRACT.md)
- [Local-First & Cloud Synchronization Roadmap (Stages A–D)](./docs/OFFLINE_SYNC_ROADMAP.md)
- [Production Launch & Acceptance Checklist](./docs/PRODUCTION_LAUNCH_CHECKLIST.md)

---

## Implemented Platform Modules

1. **Commercial Marketing Website & PWA Hub**
   - Pages: `/` (Hero, interactive Product Walkthrough, Features, DB-driven Pricing, FAQ, CTA), `/features`, `/pricing`, `/download` (Installable PWA instructions + live `app_versions`), `/about`, `/contact` (DB-backed contact form), `/faq`, `/terms`, `/privacy`, `/refund-policy`.
   - Configurable branding, company details, WhatsApp CTA, and domains via environment variables.
2. **Centralized Supabase Authentication**
   - `/signup` (Full name, Email, Phone, Password, Confirm Password, Restaurant & Primary Outlet + Email OTP / confirmation link verification + retry-safe `public.provision_owner_workspace()` RPC).
   - `/login`, `/forgot-password`, `/reset-password`, `/auth/callback`, `/auth/signout`, `src/proxy.ts` SSR cookie session refresh.
   - `GET /api/billing-app/bootstrap` shared-auth bootstrap endpoint for `app.ourdomain.com`.
3. **Multi-Tenant Database & Non-Destructive Migrations**
   - `supabase/migrations/20261203000001_initial_schema.sql`
   - `supabase/migrations/20261203000002_saas_platform_foundation.sql`
   - Tables: `profiles`, `organizations`, `organization_members`, `outlets`, `plans`, `subscriptions`, `trials`, `payments`, `webhook_events`, `invoices`, `devices`, `licenses`, `license_activations`, `app_versions`, `support_tickets`, `email_notifications`, `audit_logs`.
   - Strictly additive (`CREATE TABLE IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`) with database-enforced Row-Level Security on every table.
4. **60-Day Free Trial & Multi-Page Customer Dashboard (`/dashboard/*`)**
   - `/dashboard` (Overview with real outlet & device counts, server-timestamped trial countdown)
   - `/dashboard/subscription` (Monthly/Quarterly/Annual plans, Razorpay Checkout, payment history, GST invoices, cancellation)
   - `/dashboard/outlets` (List, add within plan quota, edit, activate/deactivate outlets)
   - `/dashboard/devices` (Activate devices, issue Ed25519 signed licenses, revoke devices)
   - `/dashboard/software` (Launch billing app, PWA install guide, live changelog)
   - `/dashboard/account` (Profile, password change, session control)
   - `/dashboard/support` (WhatsApp CTA + live support ticket submission & history)
5. **Cashfree Payments & GST Invoicing**
   - `POST /api/billing/create-order`, `POST /api/billing/verify-payment`, `POST /api/billing/cancel`, `POST /api/webhooks/cashfree` (timing-safe Base64 HMAC-SHA256 `x-webhook-timestamp` + raw body verification, replay-window check, `webhook_events` duplicate protection, and configurable CGST/SGST/IGST invoices).
6. **Asymmetric Ed25519 Software Licensing & Device APIs**
   - `GET /api/licensing/public-key`, `POST /api/devices/activate`, `POST /api/devices/[id]/revoke`, `POST /api/licensing/verify`.
   - Private key stays strictly server-side; `allow_data_export: true` is permanently enforced.
7. **Platform Admin Console (`/admin`) & Transactional Emails**
   - Server-verified `profiles.is_platform_admin` protection (`403` for non-admins).
   - Customer search, trial extension, complimentary access, suspend/reactivate, device revocation, pricing editor, app version publisher, support ticket queue, and audit log viewer.
   - Resend email integration (`src/lib/email.ts`) with `email_notifications.dedupe_key` deduplication + `POST /api/cron/trial-reminders` (Day 1, Day 30, Day 50, Day 58, Expiry).

---

## Local Development & Verification

```bash
npm install
cp .env.example .env.local

# Generate Ed25519 signing keypair for licensing env vars
npm run licensing:keygen

# TypeScript, ESLint, offline unit/security/crypto tests, and production build
npm run typecheck
npm run lint
npm test
npm run build

# Live multi-tenant Supabase RLS negative test suite (requires .env.local with Supabase keys)
npm run test:rls
```

See [`.env.example`](./.env.example) and [`docs/PRODUCTION_LAUNCH_CHECKLIST.md`](./docs/PRODUCTION_LAUNCH_CHECKLIST.md) for all environment variables and manual configuration steps (shared Supabase project binding, Razorpay keys/webhook, Resend sender domain, and initial admin promotion).
