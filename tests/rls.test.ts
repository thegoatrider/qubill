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
  trialId: string;
  originalOrgName: string;
  originalOutletName: string;
  originalTrialEndsAt: string;
}

describe("Row-Level Security (RLS) tenant isolation", () => {
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let tenantA: TenantFixture;
  let tenantB: TenantFixture;
  const createdUserIds: string[] = [];

  async function createTenant(label: string): Promise<TenantFixture> {
    const suffix = crypto.randomBytes(6).toString("hex");
    const email = `rls-${label}-${suffix}@example.com`;
    const password = `TestPass!${suffix}99`;
    const orgName = `RLS Org ${label.toUpperCase()} ${suffix}`;
    const outletName = `Outlet ${label.toUpperCase()} Main`;

    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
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

    const { data: orgs, error: orgErr } = await client
      .from("organizations")
      .select("id, name");
    assert.ifError(orgErr);
    assert.equal(orgs?.length, 1, `Tenant ${label} should see exactly 1 org`);

    const { data: outlets, error: outletErr } = await client
      .from("outlets")
      .select("id, name, organization_id");
    assert.ifError(outletErr);
    assert.equal(
      outlets?.length,
      1,
      `Tenant ${label} should see exactly 1 primary outlet`
    );

    const { data: trials, error: trialErr } = await client
      .from("trials")
      .select("id, organization_id, status, started_at, trial_ends_at");
    assert.ifError(trialErr);
    assert.equal(
      trials?.length,
      1,
      `Tenant ${label} should see exactly 1 trial`
    );

    const durationDays =
      (new Date(trials[0].trial_ends_at).getTime() -
        new Date(trials[0].started_at).getTime()) /
      (1000 * 60 * 60 * 24);
    assert.ok(
      durationDays >= 59.9 && durationDays <= 60.1,
      `Expected 60-day trial duration, got ${durationDays.toFixed(2)} days`
    );

    return {
      userId: created.user.id,
      email,
      password,
      client,
      organizationId: orgs[0].id,
      outletId: outlets[0].id,
      trialId: trials[0].id,
      originalOrgName: orgs[0].name,
      originalOutletName: outlets[0].name,
      originalTrialEndsAt: trials[0].trial_ends_at,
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

  it("NEGATIVE: Org A cannot read Org B's organization, outlet, trial, or memberships", async () => {
    const [orgsRes, outletsRes, trialsRes, membersRes] = await Promise.all([
      tenantA.client
        .from("organizations")
        .select("*")
        .eq("id", tenantB.organizationId),
      tenantA.client.from("outlets").select("*").eq("id", tenantB.outletId),
      tenantA.client.from("trials").select("*").eq("id", tenantB.trialId),
      tenantA.client
        .from("organization_members")
        .select("*")
        .eq("organization_id", tenantB.organizationId),
    ]);

    assert.ifError(orgsRes.error);
    assert.ifError(outletsRes.error);
    assert.ifError(trialsRes.error);
    assert.ifError(membersRes.error);

    assert.equal(orgsRes.data?.length, 0, "Org A read Org B organization");
    assert.equal(outletsRes.data?.length, 0, "Org A read Org B outlet");
    assert.equal(trialsRes.data?.length, 0, "Org A read Org B trial");
    assert.equal(membersRes.data?.length, 0, "Org A read Org B members");
  });

  it("NEGATIVE: Unfiltered selects from Org B never leak Org A's records", async () => {
    const [orgsRes, outletsRes, trialsRes] = await Promise.all([
      tenantB.client.from("organizations").select("id"),
      tenantB.client.from("outlets").select("id"),
      tenantB.client.from("trials").select("id"),
    ]);

    assert.ifError(orgsRes.error);
    assert.ifError(outletsRes.error);
    assert.ifError(trialsRes.error);

    assert.deepEqual(
      orgsRes.data?.map((r) => r.id),
      [tenantB.organizationId]
    );
    assert.deepEqual(
      outletsRes.data?.map((r) => r.id),
      [tenantB.outletId]
    );
    assert.deepEqual(
      trialsRes.data?.map((r) => r.id),
      [tenantB.trialId]
    );
  });

  it("NEGATIVE: Org A cannot update Org B's organization or outlet", async () => {
    await tenantA.client
      .from("organizations")
      .update({ name: "Tampered Org B" })
      .eq("id", tenantB.organizationId);

    await tenantA.client
      .from("outlets")
      .update({ name: "Tampered Outlet B" })
      .eq("id", tenantB.outletId);

    const { data: orgB } = await adminClient
      .from("organizations")
      .select("name")
      .eq("id", tenantB.organizationId)
      .single();
    const { data: outletB } = await adminClient
      .from("outlets")
      .select("name")
      .eq("id", tenantB.outletId)
      .single();

    assert.equal(orgB?.name, tenantB.originalOrgName);
    assert.equal(outletB?.name, tenantB.originalOutletName);
  });

  it("NEGATIVE: Org A cannot insert outlets or memberships into Org B", async () => {
    const { error: outletInsertErr } = await tenantA.client
      .from("outlets")
      .insert({
        organization_id: tenantB.organizationId,
        name: "Injected Outlet",
        code: "INJ-999",
      });
    assert.ok(outletInsertErr, "Expected RLS error inserting outlet into Org B");

    const { error: memberInsertErr } = await tenantA.client
      .from("organization_members")
      .insert({
        organization_id: tenantB.organizationId,
        user_id: tenantA.userId,
        role: "owner",
      });
    assert.ok(
      memberInsertErr,
      "Expected RLS error inserting membership into Org B"
    );
  });

  it("NEGATIVE: Clients cannot tamper with their own or another org's trial_ends_at", async () => {
    await tenantA.client
      .from("trials")
      .update({ trial_ends_at: "2099-01-01T00:00:00Z" })
      .eq("id", tenantA.trialId);

    await tenantA.client
      .from("trials")
      .update({ trial_ends_at: "2099-01-01T00:00:00Z" })
      .eq("id", tenantB.trialId);

    const { data: trialA } = await adminClient
      .from("trials")
      .select("trial_ends_at")
      .eq("id", tenantA.trialId)
      .single();
    const { data: trialB } = await adminClient
      .from("trials")
      .select("trial_ends_at")
      .eq("id", tenantB.trialId)
      .single();

    assert.equal(trialA?.trial_ends_at, tenantA.originalTrialEndsAt);
    assert.equal(trialB?.trial_ends_at, tenantB.originalTrialEndsAt);
  });

  it("NEGATIVE: Unauthenticated anon role can read active plans but zero tenant records", async () => {
    const [plansRes, orgsRes, outletsRes, trialsRes, membersRes] =
      await Promise.all([
        anonClient.from("plans").select("slug").eq("is_active", true),
        anonClient.from("organizations").select("id"),
        anonClient.from("outlets").select("id"),
        anonClient.from("trials").select("id"),
        anonClient.from("organization_members").select("user_id"),
      ]);

    assert.ifError(plansRes.error);
    assert.ok(
      (plansRes.data?.length ?? 0) >= 3,
      "Expected anon client to read seeded active plans"
    );

    assert.equal(orgsRes.data?.length ?? 0, 0);
    assert.equal(outletsRes.data?.length ?? 0, 0);
    assert.equal(trialsRes.data?.length ?? 0, 0);
    assert.equal(membersRes.data?.length ?? 0, 0);
  });
});
