#!/usr/bin/env node
/**
 * Provision or promote a Qubill Platform Admin + Qubilling Demo Engine account.
 * The same email and password authenticate into:
 *   1. Qubill Website Admin Portal (/admin/login -> /admin)
 *   2. Qubilling Billing Software (Demo Engine with permanent complimentary entitlement)
 *
 * Usage:
 *   ADMIN_EMAIL="admin@qubill.in" ADMIN_PASSWORD="StrongPassword!123" node scripts/setup-admin-demo.mjs
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local or environment.
 */
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: ".env.local" });
dotenv.config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD?.trim();
const adminName = process.env.ADMIN_NAME?.trim() || "Qubill Admin";
const demoOrgName = process.env.DEMO_ORG_NAME?.trim() || "Qubill Demo Engine";
const demoOutletName =
  process.env.DEMO_OUTLET_NAME?.trim() || "Demo Flagship Outlet";

if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local / environment."
  );
  process.exit(1);
}

if (!adminEmail) {
  console.error(
    'Please provide ADMIN_EMAIL (and ADMIN_PASSWORD if creating a new account).\nExample:\n  ADMIN_EMAIL="admin@qubill.in" ADMIN_PASSWORD="StrongPassword!123" node scripts/setup-admin-demo.mjs'
  );
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  // 1. Find existing auth user by email or create new one
  const { data: listData, error: listErr } =
    await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listErr) {
    throw new Error(`Failed to list auth users: ${listErr.message}`);
  }

  let user = listData.users.find(
    (u) => u.email?.toLowerCase() === adminEmail
  );

  if (!user) {
    if (!adminPassword || adminPassword.length < 8) {
      throw new Error(
        "User does not exist yet. Provide ADMIN_PASSWORD (min 8 chars) to create the admin + demo engine account."
      );
    }

    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: {
          full_name: adminName,
          organization_name: demoOrgName,
          outlet_name: demoOutletName,
          outlet_city: "Bengaluru",
          plan_slug: "business",
        },
      });

    if (createErr || !created.user) {
      throw new Error(
        `Failed to create admin user: ${createErr?.message || "Unknown error"}`
      );
    }
    user = created.user;
    console.log(`Created Supabase Auth user: ${adminEmail} (${user.id})`);
  } else {
    console.log(`Found existing Supabase Auth user: ${adminEmail} (${user.id})`);
    if (adminPassword && adminPassword.length >= 8) {
      const { error: updErr } = await supabase.auth.admin.updateUserById(
        user.id,
        { password: adminPassword, email_confirm: true }
      );
      if (updErr) {
        throw new Error(`Failed to update password: ${updErr.message}`);
      }
      console.log("Updated password and confirmed email.");
    }
  }

  // 2. Promote profile to platform admin
  const { error: profileErr } = await supabase.from("profiles").upsert(
    {
      id: user.id,
      full_name: adminName,
      email: adminEmail,
      is_platform_admin: true,
    },
    { onConflict: "id" }
  );
  if (profileErr) {
    throw new Error(`Failed to promote profile: ${profileErr.message}`);
  }

  // 3. Configure permanent complimentary Demo Engine org, subscription & license
  const { data: membership } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  let orgId = membership?.organization_id ?? null;

  if (!orgId) {
    const { data: newOrg, error: orgErr } = await supabase
      .from("organizations")
      .insert({
        owner_id: user.id,
        name: demoOrgName,
        billing_email: adminEmail,
        status: "active",
        max_outlets: 25,
        max_devices: 50,
        settings: {
          currency: "INR",
          gst_enabled: true,
          offline_grace_days: 30,
          is_demo_engine: true,
        },
      })
      .select("id")
      .single();

    if (orgErr || !newOrg) {
      throw new Error(`Failed to create demo org: ${orgErr?.message}`);
    }
    orgId = newOrg.id;

    await supabase.from("organization_members").upsert(
      {
        organization_id: orgId,
        user_id: user.id,
        role: "owner",
        status: "active",
      },
      { onConflict: "organization_id,user_id" }
    );

    await supabase.from("outlets").insert({
      organization_id: orgId,
      name: demoOutletName,
      code: "DEMO-001",
      city: "Bengaluru",
      is_primary: true,
      status: "active",
    });
  } else {
    await supabase
      .from("organizations")
      .update({
        status: "active",
        max_outlets: 25,
        max_devices: 50,
      })
      .eq("id", orgId);
  }

  const now = new Date();
  const demoEnd = new Date(now);
  demoEnd.setUTCFullYear(demoEnd.getUTCFullYear() + 10);

  const { data: businessPlan } = await supabase
    .from("plans")
    .select("id")
    .eq("slug", "business")
    .maybeSingle();

  const { data: sub } = await supabase
    .from("subscriptions")
    .upsert(
      {
        organization_id: orgId,
        plan_id: businessPlan?.id ?? null,
        plan_slug: "business",
        billing_cycle: "annual",
        status: "complimentary",
        trial_started_at: now.toISOString(),
        trial_ends_at: demoEnd.toISOString(),
        current_period_start: now.toISOString(),
        current_period_end: demoEnd.toISOString(),
        cancel_at_period_end: false,
        cancelled_at: null,
        complimentary_reason: "Platform Admin Demo Engine",
      },
      { onConflict: "organization_id" }
    )
    .select("id")
    .single();

  await supabase
    .from("trials")
    .update({ status: "converted" })
    .eq("organization_id", orgId);

  await supabase.from("licenses").upsert(
    {
      organization_id: orgId,
      subscription_id: sub?.id ?? null,
      entitlement_type: "complimentary",
      status: "active",
      max_outlets: 25,
      max_devices: 50,
      offline_validity_hours: 720,
      grace_period_days: 30,
      issued_at: now.toISOString(),
      expires_at: demoEnd.toISOString(),
      metadata: { is_demo_engine: true },
    },
    { onConflict: "organization_id" }
  );

  console.log("\n✅ Qubill Admin + Qubilling Demo Engine ready!");
  console.log(`   Email:        ${adminEmail}`);
  console.log(`   Org ID:       ${orgId}`);
  console.log(`   Entitlement:  Complimentary (valid until ${demoEnd.toISOString().slice(0, 10)}, 25 outlets, 50 devices)`);
  console.log(`   Admin Login:  /admin/login`);
  console.log(`   Demo Engine:  Use the exact same email & password on Qubilling.`);
}

main().catch((err) => {
  console.error("Setup failed:", err.message);
  process.exit(1);
});
