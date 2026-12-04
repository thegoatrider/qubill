# Production Launch & Acceptance Checklist

## 1. Supabase Shared Project (`ap-south-1`)
- [ ] Identify or provision the single shared Supabase project in `ap-south-1`.
- [ ] Run non-destructive migrations in order:
  1. `supabase/migrations/20261203000001_initial_schema.sql`
  2. `supabase/migrations/20261203000002_saas_platform_foundation.sql`
- [ ] Run Supabase Security & Performance Advisors — verify 0 critical errors.
- [ ] Configure **Authentication → URL Configuration**:
  - Site URL: `https://www.ourdomain.com`
  - Redirect URLs: `https://www.ourdomain.com/auth/callback`, `https://www.ourdomain.com/reset-password`, `https://app.ourdomain.com/**`
- [ ] Configure **Authentication → Email Templates**:
  - **Confirm signup**: Include `{{ .Token }}` (6-digit OTP) and `{{ .ConfirmationURL }}`.
  - **Reset password**: Point to `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`.
- [ ] Promote initial platform admin user in Postgres:
  ```sql
  UPDATE public.profiles SET is_platform_admin = true WHERE email = 'admin@ourdomain.com';
  ```

## 2. Secrets & Environment Variables (Vercel)
Never commit secrets to Git. Set these in Vercel Project Settings (`Production` and `Preview`):
- [ ] `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_COMPANY_NAME`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BILLING_APP_URL`
- [ ] `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_WHATSAPP_MESSAGE`
- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- [ ] `CASHFREE_ENV` (`sandbox` initially; `production` after merchant KYC), `NEXT_PUBLIC_CASHFREE_ENV`, `CASHFREE_API_VERSION` (`2025-01-01`), `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_WEBHOOK_SECRET`
- [ ] `LICENSE_SIGNING_PRIVATE_KEY_PEM`, `LICENSE_SIGNING_PUBLIC_KEY_PEM`, `LICENSE_SIGNING_KEY_ID` (generate Ed25519 pair via `npm run licensing:keygen`)
- [ ] `RESEND_API_KEY`, `EMAIL_FROM` (configured with verified SPF/DKIM domain)
- [ ] `CRON_SECRET` (for `POST /api/cron/trial-reminders` scheduled daily)
- [ ] `GST_RATE_PERCENT` (default `18`), `SELLER_GSTIN`, `SELLER_STATE_CODE`

## 3. Cashfree Webhook Setup
- [ ] Add webhook URL `https://www.ourdomain.com/api/webhooks/cashfree` in Cashfree Payment Gateway Dashboard (API Version `2025-01-01`).
- [ ] Subscribe to events: `PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_FAILED_WEBHOOK`, `PAYMENT_USER_DROPPED_WEBHOOK`, `SUBSCRIPTION_STATUS_CHANGED`, `SUBSCRIPTION_CANCELLED`.
- [ ] Set `CASHFREE_CLIENT_ID` and `CASHFREE_CLIENT_SECRET` (Cashfree signs `x-webhook-signature` with your Client Secret by default).

## 4. Automated & Manual Verification
- [ ] `npm run typecheck` passes (0 errors)
- [ ] `npm run lint` passes (0 errors)
- [ ] `npm test` passes (pricing, GST, Ed25519 licensing, Razorpay HMAC, rate-limit/security tests)
- [ ] `npm run test:rls` passes against the live Supabase project with 2 independent organizations (proving zero cross-tenant reads/writes and blocked unauthorized admin access)
- [ ] End-to-end journey verified on deployed preview:
  1. Owner visits `/` → clicks **Start 60-Day Free Trial**
  2. Registers with Full Name, Email, Phone, Password, Confirm Password, Restaurant & Outlet
  3. Verifies email → lands on `/dashboard` showing 60-day active trial, outlet, and 0 devices
  4. Activates a device in `/dashboard/devices` → signed Ed25519 license issued; revokes cleanly
  5. Tests Razorpay test checkout in `/dashboard/subscription` → verified server-side → subscription activates & GST invoice appears
  6. Opens `/download` / `/dashboard/software` → opens `app.ourdomain.com` and installs PWA
  7. Tests `/admin` as platform admin vs non-admin (403 blocked for non-admin)
  8. Tests shared login in the existing billing application once integrated per `BILLING_APP_INTEGRATION_CONTRACT.md`
