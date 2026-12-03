# Local-First & Cloud Synchronization Roadmap

Our existing restaurant billing software currently runs online against Supabase. Moving to reliable offline-capable local billing must happen in four controlled stages so we **never break live billing** and **never lose a transaction**.

---

## Stage A — Current Functionality Preservation & PWA (Ready Now)
- Audit existing Supabase billing tables and preserve all current reads/writes and historical records.
- Ensure persistent Supabase Auth sessions (`persistSession: true`, `autoRefreshToken: true`).
- Add `manifest.webmanifest`, icons, and static asset shell caching (Service Worker) so `app.ourdomain.com` installs cleanly as a PWA on Android, iOS, Windows, and macOS.
- Provide clear PWA installation instructions via `/download` and `/dashboard/software`.

## Stage B — IndexedDB Local Persistence (After Billing Schema Audit)
> **Prerequisite**: Do not migrate existing billing tables into IndexedDB until the billing app's exact data model and ID conventions are audited.

Design an IndexedDB store (e.g., via `idb` or Dexie) partitioned by `organization_id` and `outlet_id`:
- `catalog_products`: Menu items, categories, prices, GST slabs, active status (`updated_at` cursor).
- `customers`: Local customer directory (phone, name, GSTIN).
- `invoices`: Locally generated GST & non-GST bills with monotonic device-prefixed bill numbers (e.g., `OUT001-D02-000142` to avoid cross-device invoice number collisions offline).
- `sales_transactions`: Immutable payment & line-item ledger entries.
- `inventory_state`: Local stock deltas (append-only adjustments rather than blind overwrites).
- `app_settings`: Printer config, tax defaults, cached signed Ed25519 license token, last sync watermark.

## Stage C — Offline Billing & Pending Transaction Queue
- Every offline bill creates a globally unique `client_transaction_id` (UUID v7 / v4) and is committed to IndexedDB **before** printing the thermal receipt.
- Append an immutable record to `sync_outbox`:
  - `{ id, organization_id, outlet_id, device_id, entity_type, operation, payload, idempotency_key, status: 'pending'|'syncing'|'synced'|'failed', attempts, last_error, created_at }`.
- Server ingestion endpoints must enforce `UNIQUE (organization_id, idempotency_key)` so retries never create duplicate bills or double-deduct stock.
- Display persistent sync indicator in the POS header: Online / Offline, pending queue count, and last successful cloud backup timestamp.

## Stage D — Background Cloud Synchronization & Conflict Resolution
- **Background Sync**: Flush `sync_outbox` automatically on `navigator.onLine`, visibility change, and periodic backoff (exponential jitter: 5s → 15s → 60s → 5m).
- **Conflict Policy by Entity**:
  - **Bills / Payments / KOTs**: Append-only immutable ledger (`idempotency_key` deduplication; zero overwrites).
  - **Inventory**: Delta-based adjustment log (`quantity_delta`), summed server-side so two counters selling the same item offline never clobber each other's counts.
  - **Menu / Pricing / Tax Settings**: Server-authoritative LWW (last-write-wins using server `updated_at` version vector); local edits flag a conflict toast if base version drifted.
- **Cloud Backups & Multi-Device Consistency**: Periodic incremental pull by `updated_at > last_pulled_at` keeps all outlet devices consistent, and historical export remains permanently available regardless of subscription state.
