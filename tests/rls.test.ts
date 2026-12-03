import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, before, describe, it } from "node:test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

function assertEnvConfigured() {
  if (
    !SUPABASE_URL ||
    !SUPABASE_ANON_KEY ||
    !SUPABASE_SERVICE_ROLE_KEY ||
    SUPABASE_URL.includes("YOUR_PROJECT_REF") ||
    SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY") ||
    SUPABASE_SERVICE_ROLE_KEY.includes("YOUR_SUPABASE_SERVICE_ROLE_KEY")
  ) {
    throw new Error(
      "RLS tests require NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local or the environment."
    );
  }
}

interface TenantFixture {
  userId: string;
  email: string;
  password: string;
  client: SupabaseClient;
  organizationId: string;
  outletId: string;
  subscriptionId: string;
  licenseId: string;
  originalOrgName: string;
  originalOutletName: string;
  originalTrialEndsAt: string;
}

describe("Multi-tenant Row-Level Security (RLS) & Admin Authorization", () => {
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;
  const createdUserIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const suffix = crypto.randomBytes(6).toString("hex");
    const email = `rls-${label}-${suffix}@example.com`;
    const password = `TestPass!${suffix}99`;
    const orgName = `RLS Restaurant ${label.toUpperCase()} ${suffix}`;
    const outletName = `Outlet ${label.toUpperCase()} Main`;

    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: `Owner ${label.toUpperCase()}`,
          phone: "9876543210",
          organization_name: orgName,
          outlet_name: outletName,
          outlet_city: "Bengaluru",
          plan_slug: "growth",
        },
      });

    assert.ifError(createErr);
    assert.ok(created.user, `Expected created user for ${label}`);
    createdUserIds.push(created.user.id);

    const client = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: signInErr } = await client.auth.signInWithPassword({
      email,
      password,
    });
    assert.ifError(signInErr);

    const [orgsRes, outletsRes, subsRes, licRes] = await Promise.all([
      client.from("organizations").select("id, name"),
      client.from("outlets").select("id, name, organization_id"),
      client
        .from("subscriptions")
        .select("id, organization_id, status, trial_started_at, trial_ends_at"),
      client.from("licenses").select("id, organization_id, entitlement_type, status"),
    ]);

    assert.ifError(orgsRes.error);
    assert.ifError(outletsRes.error);
    assert.ifError(subsRes.error);
    assert.ifError(licRes.error);

    assert.equal(orgsRes.data?.length, 1);
    assert.equal(outletsRes.data?.length, 1);
    assert.equal(subsRes.data?.length, 1);
    assert.equal(licRes.data?.length, 1);

    assert.equal(subsRes.data[0].status, "trialing");
    assert.equal(licRes.data[0].entitlement_type, "trial");

    const durationDays =
      (new Date(subsRes.data[0].trial_ends_at).getTime() -
        new Date(subsRes.data[0].trial_started_at).getTime()) /
      86400000;
    assert.ok(
      durationDays >= 59.9 && durationDays <= 60.1,
      `Expected 60-day trial, got ${durationDays.toFixed(2)} days`
    );

    return {
      userId: created.user.id,
      email,
      password,
      client,
      organizationId: orgsRes.data[0].id,
      outletId: outletsRes.data[0].id,
      subscriptionId: subsRes.data[0].id,
      licenseId: licRes.data[0].id,
      originalOrgName: orgsRes.data[0].name,
      originalOutletName: outletsRes.data[0].name,
      originalTrialEndsAt: subsRes.data[0].trial_ends_at,
    };
  }

  before(async () => {
    assertEnvConfigured();
    adminClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    anonClient = createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    tenantA = await createTenant("a");
    tenantB = await createTenant("b");
  });

  after(async () => {
    if (!adminClient) return;
    for (const userId of createdUserIds) {
      await adminClient.auth.admin.deleteUser(userId);
    }
  });

  it("NEGATIVE: Org A cannot read Org B's org, outlet, subscription, license, profile, or members", async () => {
    const [orgsRes, outletsRes, subsRes, licRes, profRes, memRes] =
      await Promise.all([
        tenantA.client
          .from("organizations")
          .select("*")
          .eq("id", tenantB.organizationId),
        tenantA.client.from("outlets").select("*").eq("id", tenantB.outletId),
        tenantA.client
          .from("subscriptions")
          .select("*")
          .eq("id", tenantB.subscriptionId),
        tenantA.client.from("licenses").select("*").eq("id", tenantB.licenseId),
        tenantA.client.from("profiles").select("*").eq("id", tenantB.userId),
        tenantA.client
          .from("organization_members")
          .select("*")
          .eq("organization_id", tenantB.organizationId),
      ]);

    assert.equal(orgsRes.data?.length, 0);
    assert.equal(outletsRes.data?.length, 0);
    assert.equal(subsRes.data?.length, 0);
    assert.equal(licRes.data?.length, 0);
    assert.equal(profRes.data?.length, 0);
    assert.equal(memRes.data?.length, 0);
  });

  it("NEGATIVE: Org A cannot update Org B or self-escalate to platform admin", async () => {
    await tenantA.client
      .from("organizations")
      .update({ name: "Hijacked Org B" })
      .eq("id", tenantB.organizationId);

    const { error: adminEscalationErr } = await tenantA.client
      .from("profiles")
      .update({ is_platform_admin: true })
      .eq("id", tenantA.userId);

    assert.ok(adminEscalationErr, "Expected RLS rejection on self-admin escalation");

    const { data: orgB } = await adminClient
      .from("organizations")
      .select("name")
      .eq("id", tenantB.organizationId)
      .single();
    const { data: profA } = await adminClient
      .from("profiles")
      .select("is_platform_admin")
      .eq("id", tenantA.userId)
      .single();

    assert.equal(orgB?.name, tenantB.originalOrgName);
    assert.equal(profA?.is_platform_admin, false);
  });

  it("NEGATIVE: Clients cannot tamper with subscriptions, licenses, webhook_events, or email_notifications", async () => {
    await tenantA.client
      .from("subscriptions")
      .update({ status: "active", trial_ends_at: "2099-01-01T00:00:00Z" })
      .eq("id", tenantA.subscriptionId);

    await tenantA.client
      .from("licenses")
      .update({ entitlement_type: "paid", max_devices: 999 })
      .eq("id", tenantA.licenseId);

    const { data: webhookRows } = await tenantA.client
      .from("webhook_events")
      .select("id");
    const { data: emailRows } = await tenantA.client
      .from("email_notifications")
      .select("id");

    const { data: subA } = await adminClient
      .from("subscriptions")
      .select("status, trial_ends_at")
      .eq("id", tenantA.subscriptionId)
      .single();
    const { data: licA } = await adminClient
      .from("licenses")
      .select("entitlement_type, max_devices")
      .eq("id", tenantA.licenseId)
      .single();

    assert.equal(subA?.status, "trialing");
    assert.equal(subA?.trial_ends_at, tenantA.originalTrialEndsAt);
    assert.equal(licA?.entitlement_type, "trial");
    assert.notEqual(licA?.max_devices, 999);
    assert.equal(webhookRows?.length ?? 0, 0);
    assert.equal(emailRows?.length ?? 0, 0);
  });

  it("NEGATIVE: Unauthenticated anon role can read plans & app_versions but zero customer tables", async () => {
    const [plansRes, versionsRes, orgsRes, subsRes, devicesRes, invoicesRes] =
      await Promise.all([
        anonClient.from("plans").select("slug").eq("is_active", true),
        anonClient.from("app_versions").select("version"),
        anonClient.from("organizations").select("id"),
        anonClient.from("subscriptions").select("id"),
        anonClient.from("devices").select("id"),
        anonClient.from("invoices").select("id"),
      ]);

    assert.ok((plansRes.data?.length ?? 0) >= 3);
    assert.ok((versionsRes.data?.length ?? 0) >= 1);
    assert.equal(orgsRes.data?.length ?? 0, 0);
    assert.equal(subsRes.data?.length ?? 0, 0);
    assert.equal(devicesRes.data?.length ?? 0, 0);
    assert.equal(invoicesRes.data?.length ?? 0, 0);
  });
});
