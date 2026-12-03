-- Phase 2b: Explicit least-privilege Data API grants for `anon` and `authenticated`
-- All row-level access remains strictly enforced by RLS policies on every table.

grant usage on schema public to anon, authenticated;

-- Public catalog tables readable by unauthenticated visitors and signed-in users
grant select on public.plans to anon, authenticated;
grant select on public.app_versions to anon, authenticated;

-- Tenant-scoped read-only tables (writes occur strictly via trusted server APIs / triggers)
grant select on
  public.organization_members,
  public.subscriptions,
  public.trials,
  public.payments,
  public.invoices,
  public.devices,
  public.licenses,
  public.license_activations,
  public.audit_logs
to authenticated;

-- Tenant-scoped tables with owner/self updates guarded by RLS WITH CHECK
grant select, update on public.profiles, public.organizations to authenticated;
grant select, insert, update, delete on public.outlets to authenticated;
grant select, insert on public.support_tickets to authenticated;

-- Explicitly ensure internal-only tables have zero anon/authenticated grants
revoke all on public.webhook_events, public.email_notifications from anon, authenticated;
