import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCsv,
  buildDownloaderSummaries,
  buildPaymentRecords,
  buildSignupRecords,
  computeOverallReport,
  escapeCsvCell,
  type AdminDataset,
} from "../src/lib/admin-reports.ts";

const NOW = new Date("2026-12-04T12:00:00Z");

const SAMPLE_DATASET: AdminDataset = {
  plans: [
    {
      id: "plan-starter",
      slug: "starter",
      name: "Starter",
      tagline: "",
      currency: "INR",
      monthly_price: 799,
      quarterly_price: 2157,
      annual_price: 7668,
      features: [],
      is_popular: false,
      is_active: true,
      sort_order: 1,
    },
    {
      id: "plan-growth",
      slug: "growth",
      name: "Growth",
      tagline: "",
      currency: "INR",
      monthly_price: 1499,
      quarterly_price: 4047,
      annual_price: 14388,
      features: [],
      is_popular: true,
      is_active: true,
      sort_order: 2,
    },
  ],
  profiles: [
    {
      id: "user-1",
      full_name: "Riya Sharma",
      email: "riya@spiceroute.in",
      phone: "9876543210",
      is_platform_admin: false,
      created_at: "2026-12-02T10:00:00Z",
      updated_at: "2026-12-02T10:00:00Z",
    },
    {
      id: "user-2",
      full_name: "Arjun Mehta",
      email: "arjun@chaicorner.in",
      phone: "9811112222",
      is_platform_admin: false,
      created_at: "2026-10-15T10:00:00Z",
      updated_at: "2026-10-15T10:00:00Z",
    },
  ],
  memberships: [
    {
      organization_id: "org-1",
      user_id: "user-1",
      role: "owner",
      status: "active",
      created_at: "2026-12-02T10:00:00Z",
    },
    {
      organization_id: "org-2",
      user_id: "user-2",
      role: "owner",
      status: "active",
      created_at: "2026-10-15T10:00:00Z",
    },
  ],
  organizations: [
    {
      id: "org-1",
      owner_id: "user-1",
      name: "Spice Route Kitchen",
      billing_email: "riya@spiceroute.in",
      phone: "9876543210",
      status: "active",
      max_outlets: 3,
      max_devices: 6,
      created_at: "2026-12-02T10:00:00Z",
      updated_at: "2026-12-02T10:00:00Z",
    },
    {
      id: "org-2",
      owner_id: "user-2",
      name: "Chai Corner",
      billing_email: "arjun@chaicorner.in",
      phone: "9811112222",
      status: "active",
      max_outlets: 1,
      max_devices: 2,
      created_at: "2026-10-15T10:00:00Z",
      updated_at: "2026-10-15T10:00:00Z",
    },
  ],
  outlets: [
    {
      id: "out-1",
      organization_id: "org-1",
      name: "Indiranagar",
      code: "OUT-001",
      city: "Bengaluru",
      address: "",
      phone: "",
      status: "active",
      is_primary: true,
      created_at: "2026-12-02T10:00:00Z",
      updated_at: "2026-12-02T10:00:00Z",
    },
    {
      id: "out-2",
      organization_id: "org-2",
      name: "Bandra West",
      code: "OUT-001",
      city: "Mumbai",
      address: "",
      phone: "",
      status: "active",
      is_primary: true,
      created_at: "2026-10-15T10:00:00Z",
      updated_at: "2026-10-15T10:00:00Z",
    },
  ],
  subscriptions: [
    {
      id: "sub-1",
      organization_id: "org-1",
      plan_id: "plan-growth",
      plan_slug: "growth",
      billing_cycle: "quarterly",
      status: "active",
      trial_started_at: "2026-12-02T10:00:00Z",
      trial_ends_at: "2027-01-31T10:00:00Z",
      current_period_start: "2026-12-03T10:00:00Z",
      current_period_end: "2027-01-03T10:00:00Z",
      cancel_at_period_end: false,
      cancelled_at: null,
      complimentary_reason: null,
      created_at: "2026-12-02T10:00:00Z",
      updated_at: "2026-12-03T10:00:00Z",
    },
    {
      id: "sub-2",
      organization_id: "org-2",
      plan_id: "plan-starter",
      plan_slug: "starter",
      billing_cycle: "quarterly",
      status: "trialing",
      trial_started_at: "2026-10-15T10:00:00Z",
      trial_ends_at: "2026-12-14T10:00:00Z",
      current_period_start: "2026-10-15T10:00:00Z",
      current_period_end: "2026-12-14T10:00:00Z",
      cancel_at_period_end: false,
      cancelled_at: null,
      complimentary_reason: null,
      created_at: "2026-10-15T10:00:00Z",
      updated_at: "2026-10-15T10:00:00Z",
    },
  ],
  payments: [
    {
      id: "pay-1",
      organization_id: "org-1",
      subscription_id: "sub-1",
      plan_slug: "growth",
      billing_cycle: "quarterly",
      provider: "cashfree",
      cashfree_order_id: "order_cf_001",
      cashfree_payment_id: "cf_pay_001",
      currency: "INR",
      subtotal_paise: 149900,
      tax_paise: 26982,
      amount_paise: 176882,
      status: "captured",
      failure_reason: null,
      paid_at: "2026-12-03T11:00:00Z",
      created_at: "2026-12-03T10:55:00Z",
    },
    {
      id: "pay-2",
      organization_id: "org-2",
      subscription_id: "sub-2",
      plan_slug: "starter",
      billing_cycle: "quarterly",
      provider: "cashfree",
      cashfree_order_id: "order_cf_002",
      cashfree_payment_id: null,
      currency: "INR",
      subtotal_paise: 79900,
      tax_paise: 14382,
      amount_paise: 94282,
      status: "failed",
      failure_reason: "UPI timeout",
      paid_at: null,
      created_at: "2026-12-03T12:00:00Z",
    },
  ],
  invoices: [
    {
      id: "inv-1",
      organization_id: "org-1",
      payment_id: "pay-1",
      subscription_id: "sub-1",
      invoice_number: "QB-202612-0001",
      status: "paid",
      currency: "INR",
      subtotal_paise: 149900,
      gst_rate_percent: 18,
      cgst_paise: 13491,
      sgst_paise: 13491,
      igst_paise: 0,
      tax_paise: 26982,
      total_paise: 176882,
      buyer_name: "Spice Route Kitchen",
      buyer_gstin: "",
      issued_at: "2026-12-03T11:00:00Z",
      paid_at: "2026-12-03T11:00:00Z",
    },
  ],
  devices: [
    {
      id: "dev-1",
      organization_id: "org-1",
      outlet_id: "out-1",
      user_id: "user-1",
      device_identifier: "fp-1",
      device_name: "Counter 1 iPad",
      platform: "ios",
      app_version: "1.0.0",
      status: "active",
      last_active_at: "2026-12-04T09:00:00Z",
      revoked_at: null,
      created_at: "2026-12-02T12:00:00Z",
    },
  ],
  downloads: [
    {
      id: "dl-1",
      user_id: "user-1",
      organization_id: "org-1",
      email: "riya@spiceroute.in",
      full_name: "Riya Sharma",
      organization_name: "Spice Route Kitchen",
      event_type: "pwa_install",
      platform: "ios",
      app_version: "1.0.0",
      source_page: "/dashboard/software",
      user_agent: "Safari",
      ip_address: "1.2.3.4",
      metadata: {},
      created_at: "2026-12-02T11:30:00Z",
    },
    {
      id: "dl-2",
      user_id: null,
      organization_id: null,
      email: "",
      full_name: "",
      organization_name: "",
      event_type: "app_launch",
      platform: "android",
      app_version: "1.0.0",
      source_page: "/download",
      user_agent: "Chrome",
      ip_address: "5.6.7.8",
      metadata: {},
      created_at: "2026-12-03T15:00:00Z",
    },
  ],
};

describe("Admin reports, signup/payment/download aggregation, and CSV exports", () => {
  it("merges profiles, organizations, payments, devices, and downloads per signup", () => {
    const signups = buildSignupRecords(SAMPLE_DATASET);
    assert.equal(signups.length, 2);

    const riya = signups.find((s) => s.email === "riya@spiceroute.in");
    assert.ok(riya);
    assert.equal(riya.organizationName, "Spice Route Kitchen");
    assert.equal(riya.city, "Bengaluru");
    assert.equal(riya.hasPaid, true);
    assert.equal(riya.totalPaidPaise, 176882);
    assert.equal(riya.hasDownloaded, true);
    assert.equal(riya.activeDevicesCount, 1);

    const arjun = signups.find((s) => s.email === "arjun@chaicorner.in");
    assert.ok(arjun);
    assert.equal(arjun.hasPaid, false);
    assert.equal(arjun.hasDownloaded, false);
  });

  it("enriches payment records with restaurant, owner, and GST invoice number", () => {
    const payments = buildPaymentRecords(SAMPLE_DATASET);
    assert.equal(payments.length, 2);
    const paid = payments.find((p) => p.status === "captured");
    assert.ok(paid);
    assert.equal(paid.organizationName, "Spice Route Kitchen");
    assert.equal(paid.customerName, "Riya Sharma");
    assert.equal(paid.invoiceNumber, "QB-202612-0001");
  });

  it("aggregates unique software downloaders including authenticated orgs and guest visitors", () => {
    const downloaders = buildDownloaderSummaries(SAMPLE_DATASET);
    assert.equal(downloaders.length, 2);
    const org1 = downloaders.find((d) => d.organizationId === "org-1");
    assert.ok(org1);
    assert.equal(org1.pwaInstalls, 1);
    assert.equal(org1.activeDevicesCount, 1);
    assert.deepEqual(org1.platforms, ["ios"]);
  });

  it("computes overall report KPIs, date-range filtering, conversion funnel, and breakdowns", () => {
    const allReport = computeOverallReport(SAMPLE_DATASET, "all", NOW);
    assert.equal(allReport.kpis.totalSignups, 2);
    assert.equal(allReport.kpis.paidCustomers, 1);
    assert.equal(allReport.kpis.totalRevenuePaise, 176882);
    assert.equal(allReport.kpis.gstCollectedPaise, 26982);
    assert.equal(allReport.kpis.estimatedMrrPaise, 134900);
    assert.equal(allReport.kpis.failedPaymentsCount, 1);
    assert.equal(allReport.kpis.trialToPaidRatePercent, 50);
    assert.equal(allReport.kpis.signupToDownloadRatePercent, 50);
    assert.equal(allReport.funnel.length, 4);
    assert.equal(allReport.funnel[0].count, 2);
    assert.equal(allReport.funnel[3].count, 1);

    // 7-day range excludes Oct 15 signup (arjun)
    const weekReport = computeOverallReport(SAMPLE_DATASET, "7d", NOW);
    assert.equal(weekReport.kpis.totalSignups, 1);
    assert.equal(weekReport.kpis.trialToPaidRatePercent, 100);
    assert.equal(weekReport.trend.length, 7);
  });

  it("escapes CSV cells safely and neutralizes spreadsheet formula injection", () => {
    assert.equal(escapeCsvCell('Hello, "World"'), '"Hello, ""World"""');
    assert.equal(escapeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
    assert.equal(escapeCsvCell("+12345"), "'+12345");
    assert.equal(escapeCsvCell("@SUM(A1:A2)"), "'@SUM(A1:A2)");

    const csv = buildCsv(["Name", "Formula"], [["Spice, Inc.", "=1+1"]]);
    assert.equal(csv, 'Name,Formula\r\n"Spice, Inc.",\'=1+1');
  });
});
