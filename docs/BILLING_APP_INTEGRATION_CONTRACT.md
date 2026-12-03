# Shared Authentication & Billing Application Integration Contract

> **Scope Note**: The existing restaurant billing web application (`app.ourdomain.com`) is not present in this workspace. This document defines the exact integration contract between the website/platform backend (`www.ourdomain.com`) and the existing billing application so both run on **one shared Supabase Auth instance and one Postgres database**.

## 1. Required Information from the Existing Billing Application

Before applying the SaaS migrations to the billing app's Supabase project, collect:

1. **Supabase Project Reference & Region**: Confirm the `project_ref` of the billing app's Supabase project (expected `ap-south-1`).
2. **Existing Schema Inventory**: Export `information_schema.tables` and `information_schema.columns` for `public` to verify there are no column-type conflicts with:
   - `profiles`, `organizations`, `organization_members`, `outlets`, `plans`, `subscriptions`, `payments`, `invoices`, `devices`, `licenses`, `license_activations`, `app_versions`, `support_tickets`, `email_notifications`, `audit_logs`, `webhook_events`.
   - Note: All migrations use `CREATE TABLE IF NOT EXISTS` and `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, preserving all existing billing tables (e.g., orders, menu items, bills, taxes, inventory).
3. **Existing Auth Usage**: Confirm whether existing billing users authenticate via `auth.users` (email/password or phone) so a non-destructive backfill script can link existing users to `profiles`, `organizations`, `organization_members`, and `outlets`.
4. **Domain / Redirect Whitelist**: Production & staging URLs for `www.ourdomain.com` and `app.ourdomain.com`.

### Safe Consolidation Strategy (If Website & Billing App Initially Used Different Projects)
- **Preferred path**: Point the website's `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` directly to the **existing billing app's Supabase project**, then run the additive SaaS migrations on that project.
- **Never** run two separate Supabase Auth projects in production and never copy/sync passwords between systems.

---

## 2. Shared Authentication Flow

1. **Website Registration (`www.ourdomain.com/signup`)**:
   - Calls `supabase.auth.signUp({ email, password, options: { data: { full_name, phone, organization_name, outlet_name, outlet_city, plan_slug } } })`.
   - Supabase sends email verification (OTP / confirmation link).
   - After verification, `/api/auth/provision` invokes the idempotent `public.provision_owner_workspace()` RPC, guaranteeing `profiles`, `organizations`, `organization_members` (`owner`), primary `outlets`, `subscriptions` (`status = 'trialing'`, `trial_ends_at = now() + 60 days`), and `licenses` (`entitlement_type = 'trial'`) exist.
2. **Billing App Login (`app.ourdomain.com`)**:
   - Uses `@supabase/supabase-js` configured with the **exact same** `SUPABASE_URL` and `SUPABASE_ANON_KEY`:
     ```ts
     import { createClient } from "@supabase/supabase-js";

     export const supabase = createClient(
       import.meta.env.VITE_SUPABASE_URL, // same project as website
       import.meta.env.VITE_SUPABASE_ANON_KEY,
       {
         auth: {
           persistSession: true,
           autoRefreshToken: true,
           detectSessionInUrl: true,
           storageKey: "counteros-auth-session",
         },
       }
     );
     ```
   - Customer enters the exact same email & password created on the website (`supabase.auth.signInWithPassword`).
   - Do **not** create a billing-app-specific user table with separate passwords.
   - Because `www.ourdomain.com` and `app.ourdomain.com` are sibling subdomains, each app maintains its own session storage (SSR HTTP-only cookies on `www`, persistent localStorage/IndexedDB session on `app`) against the same Supabase Auth identity.

---

## 3. Billing Application Bootstrap & Entitlement APIs

All endpoints live on `https://www.ourdomain.com` and accept `Authorization: Bearer <supabase_access_token>` (CORS-ready when `NEXT_PUBLIC_BILLING_APP_URL` is configured).

### A. `GET /api/billing-app/bootstrap`
Returns the authenticated user's profile, authorized organizations, outlets, active subscription/trial status, and active license summary.

**Request**:
```http
GET /api/billing-app/bootstrap
Authorization: Bearer <supabase_access_token>
```

**Response (`200 OK`)**:
```json
{
  "user": { "id": "uuid", "email": "owner@cafe.in", "full_name": "Riya Sharma" },
  "organizations": [
    {
      "id": "org-uuid",
      "name": "Sunrise Cafe",
      "role": "owner",
      "status": "active",
      "max_outlets": 3,
      "max_devices": 5,
      "outlets": [
        { "id": "outlet-uuid", "name": "Indiranagar Main", "code": "OUT-001", "status": "active", "is_primary": true }
      ],
      "subscription": {
        "id": "sub-uuid",
        "plan_slug": "growth",
        "status": "trialing",
        "trial_ends_at": "2027-02-01T12:00:00Z",
        "days_remaining": 60
      },
      "license": {
        "id": "lic-uuid",
        "entitlement_type": "trial",
        "status": "active",
        "expires_at": "2027-02-01T12:00:00Z",
        "offline_validity_hours": 168,
        "grace_period_days": 7
      }
    }
  ]
}
```

### B. `POST /api/devices/activate`
Registers/activates the current browser/PWA device against a selected organization + outlet and returns an **Ed25519-signed license token**.

**Request**:
```json
{
  "organization_id": "org-uuid",
  "outlet_id": "outlet-uuid",
  "device_identifier": "stable-browser-fingerprint-or-uuid",
  "device_name": "Counter 1 iPad",
  "platform": "pwa",
  "app_version": "1.0.0"
}
```

### C. `POST /api/licensing/verify`
Refreshes device heartbeat (`last_active_at`), checks subscription & revocation status, and returns a fresh signed token.

### D. `GET /api/licensing/public-key`
Returns the Ed25519 public key (PEM) and `key_id` for offline verification inside `app.ourdomain.com`. The private signing key NEVER leaves the server.

### E. Data Export Guarantee
Every issued license payload sets `"allow_data_export": true`. Even if a trial expires or a subscription lapses, the billing application **must always permit exporting historical invoices, orders, and GST reports**.

---

## 4. Remaining Changes Needed Inside the Billing App Repo

Once the billing app repository is opened, implement:
1. Point Supabase client config to the shared project and enable persistent session auth.
2. Call `GET /api/billing-app/bootstrap` post-login to populate the organization & outlet selector.
3. Attach `organization_id` and `outlet_id` to all new billing queries/writes and enforce RLS on existing billing tables.
4. Generate a stable device UUID in localStorage, call `POST /api/devices/activate`, cache the Ed25519 public key + signed token, and verify locally while offline.
5. Add a Web App Manifest + Service Worker (Stage A of [`OFFLINE_SYNC_ROADMAP.md`](./OFFLINE_SYNC_ROADMAP.md)) so `app.ourdomain.com` is installable as a PWA.
