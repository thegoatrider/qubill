import type {
  Device,
  Invoice,
  Organization,
  OrganizationMember,
  Outlet,
  Payment,
  Plan,
  Profile,
  SoftwareDownload,
  Subscription,
} from "./types";

export type DateRangeKey = "7d" | "30d" | "90d" | "all";

export interface AdminDataset {
  profiles: Profile[];
  memberships: OrganizationMember[];
  organizations: Organization[];
  outlets: Outlet[];
  subscriptions: Subscription[];
  payments: Payment[];
  invoices: Invoice[];
  devices: Device[];
  downloads: SoftwareDownload[];
  plans: Plan[];
}

export interface AdminSignupRecord {
  id: string;
  userId: string | null;
  fullName: string;
  email: string;
  phone: string;
  isPlatformAdmin: boolean;
  signedUpAt: string;
  organizationId: string | null;
  organizationName: string;
  organizationStatus: "active" | "suspended" | "cancelled";
  city: string;
  outletCount: number;
  maxOutlets: number;
  maxDevices: number;
  planSlug: string;
  billingCycle: string;
  subscriptionStatus: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  hasPaid: boolean;
  capturedPaymentsCount: number;
  totalPaidPaise: number;
  lastPaidAt: string | null;
  hasDownloaded: boolean;
  downloadCount: number;
  lastDownloadAt: string | null;
  downloadPlatforms: string[];
  activeDevicesCount: number;
  totalDevicesCount: number;
}

export interface AdminPaymentRecord {
  id: string;
  organizationId: string;
  organizationName: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  planSlug: string;
  billingCycle: string;
  provider: string;
  orderId: string;
  paymentId: string;
  invoiceNumber: string;
  currency: string;
  subtotalPaise: number;
  taxPaise: number;
  amountPaise: number;
  status: Payment["status"];
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface AdminDownloaderSummary {
  key: string;
  userId: string | null;
  organizationId: string | null;
  customerName: string;
  email: string;
  organizationName: string;
  totalEvents: number;
  pwaInstalls: number;
  appLaunches: number;
  deviceActivations: number;
  activeDevicesCount: number;
  platforms: string[];
  latestVersion: string;
  firstDownloadedAt: string;
  lastDownloadedAt: string;
}

export interface TrendBucket {
  key: string;
  label: string;
  signups: number;
  revenuePaise: number;
  downloads: number;
}

export interface OverallReportSummary {
  dateRange: DateRangeKey;
  rangeStartIso: string | null;
  kpis: {
    totalSignups: number;
    totalOrganizations: number;
    paidCustomers: number;
    activeSubscribers: number;
    trialingCustomers: number;
    complimentaryCustomers: number;
    totalRevenuePaise: number;
    subtotalRevenuePaise: number;
    gstCollectedPaise: number;
    estimatedMrrPaise: number;
    capturedPaymentsCount: number;
    pendingPaymentsCount: number;
    failedPaymentsCount: number;
    refundedPaymentsCount: number;
    totalDownloadEvents: number;
    uniqueDownloaders: number;
    activeDevicesCount: number;
    trialToPaidRatePercent: number;
    signupToDownloadRatePercent: number;
  };
  funnel: Array<{
    stage: string;
    count: number;
    percentOfSignups: number;
  }>;
  trend: TrendBucket[];
  planBreakdown: Array<{
    slug: string;
    name: string;
    totalOrgs: number;
    paidOrgs: number;
    trialingOrgs: number;
    revenuePaise: number;
  }>;
  statusBreakdown: Array<{
    status: string;
    count: number;
    sharePercent: number;
  }>;
  platformBreakdown: Array<{
    platform: string;
    count: number;
    sharePercent: number;
  }>;
  cityBreakdown: Array<{
    city: string;
    outletsCount: number;
    orgsCount: number;
  }>;
}

export function getRangeStartDate(
  range: DateRangeKey,
  now: Date = new Date()
): Date | null {
  if (range === "all") return null;
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return new Date(now.getTime() - days * 86_400_000);
}

function isOnOrAfter(iso: string | null | undefined, start: Date | null): boolean {
  if (!start) return true;
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t >= start.getTime();
}

function roundPercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function resolveEffectiveSubscriptionStatus(
  sub: Subscription | null,
  nowMs: number = Date.now()
): string {
  if (!sub) return "none";
  if (sub.status === "active" && sub.current_period_end) {
    const endMs = new Date(sub.current_period_end).getTime();
    if (Number.isFinite(endMs) && endMs <= nowMs) {
      return "expired";
    }
  }
  return sub.status ?? "none";
}

export function buildSignupRecords(data: AdminDataset): AdminSignupRecord[] {
  const orgById = new Map(data.organizations.map((o) => [o.id, o]));
  const subByOrgId = new Map(
    data.subscriptions.map((s) => [s.organization_id, s])
  );

  const outletsByOrgId = new Map<string, Outlet[]>();
  for (const outlet of data.outlets) {
    const arr = outletsByOrgId.get(outlet.organization_id) ?? [];
    arr.push(outlet);
    outletsByOrgId.set(outlet.organization_id, arr);
  }

  const devicesByOrgId = new Map<string, Device[]>();
  for (const device of data.devices) {
    const arr = devicesByOrgId.get(device.organization_id) ?? [];
    arr.push(device);
    devicesByOrgId.set(device.organization_id, arr);
  }

  const paymentsByOrgId = new Map<string, Payment[]>();
  for (const payment of data.payments) {
    const arr = paymentsByOrgId.get(payment.organization_id) ?? [];
    arr.push(payment);
    paymentsByOrgId.set(payment.organization_id, arr);
  }

  const downloadsByOrgId = new Map<string, SoftwareDownload[]>();
  const downloadsByUserId = new Map<string, SoftwareDownload[]>();
  for (const dl of data.downloads) {
    if (dl.organization_id) {
      const arr = downloadsByOrgId.get(dl.organization_id) ?? [];
      arr.push(dl);
      downloadsByOrgId.set(dl.organization_id, arr);
    }
    if (dl.user_id) {
      const arr = downloadsByUserId.get(dl.user_id) ?? [];
      arr.push(dl);
      downloadsByUserId.set(dl.user_id, arr);
    }
  }

  const primaryOrgIdByUserId = new Map<string, string>();
  for (const m of data.memberships) {
    if (!primaryOrgIdByUserId.has(m.user_id) || m.role === "owner") {
      primaryOrgIdByUserId.set(m.user_id, m.organization_id);
    }
  }
  for (const org of data.organizations) {
    if (!primaryOrgIdByUserId.has(org.owner_id)) {
      primaryOrgIdByUserId.set(org.owner_id, org.id);
    }
  }

  const coveredOrgIds = new Set<string>();
  const records: AdminSignupRecord[] = [];

  for (const profile of data.profiles) {
    const orgId = primaryOrgIdByUserId.get(profile.id) ?? null;
    const org = orgId ? orgById.get(orgId) ?? null : null;
    if (org) coveredOrgIds.add(org.id);

    const sub = org ? subByOrgId.get(org.id) ?? null : null;
    const orgOutlets = org ? outletsByOrgId.get(org.id) ?? [] : [];
    const primaryOutlet =
      orgOutlets.find((o) => o.is_primary) ?? orgOutlets[0] ?? null;
    const orgDevices = org ? devicesByOrgId.get(org.id) ?? [] : [];
    const orgPayments = org ? paymentsByOrgId.get(org.id) ?? [] : [];
    const capturedPayments = orgPayments.filter((p) => p.status === "captured");
    const totalPaidPaise = capturedPayments.reduce(
      (sum, p) => sum + (p.amount_paise || 0),
      0
    );

    const dlSet = new Map<string, SoftwareDownload>();
    for (const dl of downloadsByUserId.get(profile.id) ?? []) {
      dlSet.set(dl.id, dl);
    }
    if (org) {
      for (const dl of downloadsByOrgId.get(org.id) ?? []) {
        dlSet.set(dl.id, dl);
      }
    }
    const mergedDownloads = Array.from(dlSet.values()).sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    const platforms = Array.from(
      new Set([
        ...mergedDownloads.map((d) => d.platform).filter(Boolean),
        ...orgDevices.map((d) => d.platform).filter(Boolean),
      ])
    );

    const activeDevicesCount = orgDevices.filter(
      (d) => d.status === "active"
    ).length;

    const latestDeviceAt = orgDevices
      .map((d) => d.created_at)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];

    records.push({
      id: profile.id,
      userId: profile.id,
      fullName: profile.full_name || org?.name || profile.email || "Unknown",
      email: profile.email || org?.billing_email || "",
      phone: profile.phone || org?.phone || primaryOutlet?.phone || "",
      isPlatformAdmin: Boolean(profile.is_platform_admin),
      signedUpAt: profile.created_at || org?.created_at || "",
      organizationId: org?.id ?? null,
      organizationName: org?.name ?? "Unassigned Workspace",
      organizationStatus: org?.status ?? "active",
      city: primaryOutlet?.city ?? "",
      outletCount: orgOutlets.length,
      maxOutlets: org?.max_outlets ?? 3,
      maxDevices: org?.max_devices ?? 6,
      planSlug: sub?.plan_slug ?? "—",
      billingCycle: sub?.billing_cycle ?? "monthly",
      subscriptionStatus: resolveEffectiveSubscriptionStatus(sub),
      trialEndsAt: sub?.trial_ends_at ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      hasPaid: capturedPayments.length > 0,
      capturedPaymentsCount: capturedPayments.length,
      totalPaidPaise,
      lastPaidAt:
        capturedPayments[0]?.paid_at ?? capturedPayments[0]?.created_at ?? null,
      hasDownloaded: mergedDownloads.length > 0 || orgDevices.length > 0,
      downloadCount: mergedDownloads.length,
      lastDownloadAt: mergedDownloads[0]?.created_at ?? latestDeviceAt ?? null,
      downloadPlatforms: platforms,
      activeDevicesCount,
      totalDevicesCount: orgDevices.length,
    });
  }

  // Include any legacy organizations that don't have a matching profile row
  for (const org of data.organizations) {
    if (coveredOrgIds.has(org.id)) continue;
    const sub = subByOrgId.get(org.id) ?? null;
    const orgOutlets = outletsByOrgId.get(org.id) ?? [];
    const primaryOutlet =
      orgOutlets.find((o) => o.is_primary) ?? orgOutlets[0] ?? null;
    const orgDevices = devicesByOrgId.get(org.id) ?? [];
    const orgPayments = paymentsByOrgId.get(org.id) ?? [];
    const capturedPayments = orgPayments.filter((p) => p.status === "captured");
    const totalPaidPaise = capturedPayments.reduce(
      (sum, p) => sum + (p.amount_paise || 0),
      0
    );
    const orgDownloads = downloadsByOrgId.get(org.id) ?? [];
    const platforms = Array.from(
      new Set([
        ...orgDownloads.map((d) => d.platform).filter(Boolean),
        ...orgDevices.map((d) => d.platform).filter(Boolean),
      ])
    );

    records.push({
      id: org.id,
      userId: org.owner_id,
      fullName: org.name,
      email: org.billing_email ?? "",
      phone: org.phone ?? primaryOutlet?.phone ?? "",
      isPlatformAdmin: false,
      signedUpAt: org.created_at,
      organizationId: org.id,
      organizationName: org.name,
      organizationStatus: org.status ?? "active",
      city: primaryOutlet?.city ?? "",
      outletCount: orgOutlets.length,
      maxOutlets: org.max_outlets ?? 3,
      maxDevices: org.max_devices ?? 6,
      planSlug: sub?.plan_slug ?? "—",
      billingCycle: sub?.billing_cycle ?? "monthly",
      subscriptionStatus: resolveEffectiveSubscriptionStatus(sub),
      trialEndsAt: sub?.trial_ends_at ?? null,
      currentPeriodEnd: sub?.current_period_end ?? null,
      hasPaid: capturedPayments.length > 0,
      capturedPaymentsCount: capturedPayments.length,
      totalPaidPaise,
      lastPaidAt:
        capturedPayments[0]?.paid_at ?? capturedPayments[0]?.created_at ?? null,
      hasDownloaded: orgDownloads.length > 0 || orgDevices.length > 0,
      downloadCount: orgDownloads.length,
      lastDownloadAt: orgDownloads[0]?.created_at ?? null,
      downloadPlatforms: platforms,
      activeDevicesCount: orgDevices.filter((d) => d.status === "active").length,
      totalDevicesCount: orgDevices.length,
    });
  }

  return records.sort(
    (a, b) =>
      new Date(b.signedUpAt).getTime() - new Date(a.signedUpAt).getTime()
  );
}

export function buildPaymentRecords(data: AdminDataset): AdminPaymentRecord[] {
  const orgById = new Map(data.organizations.map((o) => [o.id, o]));
  const profileById = new Map(data.profiles.map((p) => [p.id, p]));
  const invoiceByPaymentId = new Map(
    data.invoices
      .filter((inv) => Boolean(inv.payment_id))
      .map((inv) => [inv.payment_id!, inv])
  );

  return data.payments
    .map((payment) => {
      const org = orgById.get(payment.organization_id);
      const owner = org ? profileById.get(org.owner_id) : undefined;
      const invoice = invoiceByPaymentId.get(payment.id);

      return {
        id: payment.id,
        organizationId: payment.organization_id,
        organizationName: org?.name ?? "Unknown Restaurant",
        customerName: owner?.full_name || org?.name || "—",
        customerEmail: owner?.email || org?.billing_email || "—",
        customerPhone: owner?.phone || org?.phone || "",
        planSlug: payment.plan_slug ?? "—",
        billingCycle: payment.billing_cycle ?? "monthly",
        provider: payment.provider || "cashfree",
        orderId: payment.cashfree_order_id || "—",
        paymentId: payment.cashfree_payment_id || "—",
        invoiceNumber: invoice?.invoice_number ?? "—",
        currency: payment.currency || "INR",
        subtotalPaise: payment.subtotal_paise || 0,
        taxPaise: payment.tax_paise || 0,
        amountPaise: payment.amount_paise || 0,
        status: payment.status,
        failureReason: payment.failure_reason ?? null,
        paidAt: payment.paid_at,
        createdAt: payment.created_at,
      };
    })
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export function buildDownloaderSummaries(
  data: AdminDataset
): AdminDownloaderSummary[] {
  const orgById = new Map(data.organizations.map((o) => [o.id, o]));
  const profileById = new Map(data.profiles.map((p) => [p.id, p]));

  const activeDevicesByOrg = new Map<string, number>();
  for (const d of data.devices) {
    if (d.status === "active") {
      activeDevicesByOrg.set(
        d.organization_id,
        (activeDevicesByOrg.get(d.organization_id) ?? 0) + 1
      );
    }
  }

  const groups = new Map<string, AdminDownloaderSummary>();

  function upsert(entry: {
    key: string;
    userId: string | null;
    organizationId: string | null;
    customerName: string;
    email: string;
    organizationName: string;
    eventType: SoftwareDownload["event_type"];
    platform: string;
    version: string;
    timestamp: string;
  }) {
    const existing = groups.get(entry.key);
    if (!existing) {
      groups.set(entry.key, {
        key: entry.key,
        userId: entry.userId,
        organizationId: entry.organizationId,
        customerName: entry.customerName,
        email: entry.email,
        organizationName: entry.organizationName,
        totalEvents: 1,
        pwaInstalls: entry.eventType === "pwa_install" ? 1 : 0,
        appLaunches: entry.eventType === "app_launch" ? 1 : 0,
        deviceActivations: entry.eventType === "device_activated" ? 1 : 0,
        activeDevicesCount: entry.organizationId
          ? activeDevicesByOrg.get(entry.organizationId) ?? 0
          : 0,
        platforms: entry.platform ? [entry.platform] : [],
        latestVersion: entry.version || "1.0.0",
        firstDownloadedAt: entry.timestamp,
        lastDownloadedAt: entry.timestamp,
      });
      return;
    }

    existing.totalEvents += 1;
    if (entry.eventType === "pwa_install") existing.pwaInstalls += 1;
    if (entry.eventType === "app_launch") existing.appLaunches += 1;
    if (entry.eventType === "device_activated") existing.deviceActivations += 1;
    if (entry.platform && !existing.platforms.includes(entry.platform)) {
      existing.platforms.push(entry.platform);
    }
    if (
      new Date(entry.timestamp).getTime() <
      new Date(existing.firstDownloadedAt).getTime()
    ) {
      existing.firstDownloadedAt = entry.timestamp;
    }
    if (
      new Date(entry.timestamp).getTime() >=
      new Date(existing.lastDownloadedAt).getTime()
    ) {
      existing.lastDownloadedAt = entry.timestamp;
      if (entry.version) existing.latestVersion = entry.version;
    }
  }

  for (const dl of data.downloads) {
    const org = dl.organization_id ? orgById.get(dl.organization_id) : undefined;
    const profile = dl.user_id ? profileById.get(dl.user_id) : undefined;
    const key =
      dl.organization_id ||
      dl.user_id ||
      (dl.email ? `email:${dl.email.toLowerCase()}` : `anon:${dl.ip_address || dl.id}`);

    upsert({
      key,
      userId: dl.user_id,
      organizationId: dl.organization_id,
      customerName:
        dl.full_name ||
        profile?.full_name ||
        org?.name ||
        (dl.email ? dl.email : "Guest Visitor"),
      email: dl.email || profile?.email || org?.billing_email || "—",
      organizationName:
        dl.organization_name || org?.name || (dl.user_id ? "—" : "Public Website Visitor"),
      eventType: dl.event_type,
      platform: dl.platform,
      version: dl.app_version,
      timestamp: dl.created_at,
    });
  }

  // Also include organizations that activated a POS device even before software_downloads tracking existed
  for (const device of data.devices) {
    const org = orgById.get(device.organization_id);
    const owner = org ? profileById.get(org.owner_id) : undefined;
    const key = device.organization_id;
    const existing = groups.get(key);
    if (!existing) {
      upsert({
        key,
        userId: device.user_id ?? org?.owner_id ?? null,
        organizationId: device.organization_id,
        customerName: owner?.full_name || org?.name || "Unknown",
        email: owner?.email || org?.billing_email || "—",
        organizationName: org?.name ?? "Unknown Restaurant",
        eventType: "device_activated",
        platform: device.platform || "pwa",
        version: device.app_version || "1.0.0",
        timestamp: device.created_at,
      });
    } else if (device.platform && !existing.platforms.includes(device.platform)) {
      existing.platforms.push(device.platform);
    }
  }

  return Array.from(groups.values()).sort(
    (a, b) =>
      new Date(b.lastDownloadedAt).getTime() -
      new Date(a.lastDownloadedAt).getTime()
  );
}

function buildTrendBuckets(
  range: DateRangeKey,
  signups: AdminSignupRecord[],
  payments: Payment[],
  downloads: SoftwareDownload[],
  now: Date
): TrendBucket[] {
  const buckets = new Map<string, TrendBucket>();

  if (range === "7d" || range === "30d") {
    const days = range === "7d" ? 7 : 30;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
      });
      buckets.set(key, { key, label, signups: 0, revenuePaise: 0, downloads: 0 });
    }

    const assignKey = (iso: string) => iso.slice(0, 10);
    for (const s of signups) {
      const b = buckets.get(assignKey(s.signedUpAt));
      if (b) b.signups += 1;
    }
    for (const p of payments) {
      if (p.status !== "captured") continue;
      const b = buckets.get(assignKey(p.paid_at ?? p.created_at));
      if (b) b.revenuePaise += p.amount_paise || 0;
    }
    for (const d of downloads) {
      const b = buckets.get(assignKey(d.created_at));
      if (b) b.downloads += 1;
    }

    return Array.from(buckets.values());
  }

  // Monthly buckets (last 6 months for 90d / all time, or covering full dataset)
  const monthsCount = range === "90d" ? 4 : 6;
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString("en-IN", {
      month: "short",
      year: "2-digit",
    });
    buckets.set(key, { key, label, signups: 0, revenuePaise: 0, downloads: 0 });
  }

  const monthKey = (iso: string) => iso.slice(0, 7);
  for (const s of signups) {
    const b = buckets.get(monthKey(s.signedUpAt));
    if (b) b.signups += 1;
  }
  for (const p of payments) {
    if (p.status !== "captured") continue;
    const b = buckets.get(monthKey(p.paid_at ?? p.created_at));
    if (b) b.revenuePaise += p.amount_paise || 0;
  }
  for (const d of downloads) {
    const b = buckets.get(monthKey(d.created_at));
    if (b) b.downloads += 1;
  }

  return Array.from(buckets.values());
}

export function computeOverallReport(
  data: AdminDataset,
  range: DateRangeKey = "all",
  now: Date = new Date()
): OverallReportSummary {
  const start = getRangeStartDate(range, now);
  const allSignups = buildSignupRecords(data);

  const rangeSignups = allSignups.filter((s) => isOnOrAfter(s.signedUpAt, start));
  const rangePayments = data.payments.filter((p) =>
    isOnOrAfter(p.paid_at ?? p.created_at, start)
  );
  const rangeDownloads = data.downloads.filter((d) =>
    isOnOrAfter(d.created_at, start)
  );
  const rangeDevices = data.devices.filter((d) =>
    isOnOrAfter(d.created_at, start)
  );

  const capturedPayments = rangePayments.filter((p) => p.status === "captured");
  const totalRevenuePaise = capturedPayments.reduce(
    (sum, p) => sum + (p.amount_paise || 0),
    0
  );
  const subtotalRevenuePaise = capturedPayments.reduce(
    (sum, p) => sum + (p.subtotal_paise || 0),
    0
  );
  const gstCollectedPaise = capturedPayments.reduce(
    (sum, p) => sum + (p.tax_paise || 0),
    0
  );

  const paidOrgIdsInRange = new Set(
    capturedPayments.map((p) => p.organization_id)
  );

  const uniqueDownloaderKeys = new Set<string>();
  for (const dl of rangeDownloads) {
    uniqueDownloaderKeys.add(
      dl.organization_id || dl.user_id || dl.email || dl.ip_address || dl.id
    );
  }
  for (const dev of rangeDevices) {
    uniqueDownloaderKeys.add(dev.organization_id);
  }

  // Estimate MRR from currently active paid subscriptions
  const planBySlug = new Map(data.plans.map((p) => [p.slug, p]));
  let estimatedMrrPaise = 0;
  for (const sub of data.subscriptions) {
    if (sub.status !== "active") continue;
    const plan = planBySlug.get(sub.plan_slug);
    if (!plan) continue;
    if (sub.billing_cycle === "annual") {
      estimatedMrrPaise += Math.round((plan.annual_price * 100) / 12);
    } else if (sub.billing_cycle === "quarterly") {
      estimatedMrrPaise += Math.round((plan.quarterly_price * 100) / 3);
    } else {
      estimatedMrrPaise += Math.round(plan.monthly_price * 100);
    }
  }

  const activeSubscribers = data.subscriptions.filter(
    (s) => s.status === "active"
  ).length;
  const trialingCustomers = data.subscriptions.filter(
    (s) => s.status === "trialing"
  ).length;
  const complimentaryCustomers = data.subscriptions.filter(
    (s) => s.status === "complimentary"
  ).length;

  // Funnel scoped to signups in selected range
  const totalSignups = rangeSignups.length;
  const downloadedSignups = rangeSignups.filter((s) => s.hasDownloaded).length;
  const activatedDeviceSignups = rangeSignups.filter(
    (s) => s.totalDevicesCount > 0
  ).length;
  const paidSignups = rangeSignups.filter((s) => s.hasPaid).length;

  const funnel = [
    {
      stage: "Signed Up",
      count: totalSignups,
      percentOfSignups: totalSignups > 0 ? 100 : 0,
    },
    {
      stage: "Downloaded / Launched Qubilling",
      count: downloadedSignups,
      percentOfSignups: roundPercent(downloadedSignups, totalSignups),
    },
    {
      stage: "Activated Counter Device",
      count: activatedDeviceSignups,
      percentOfSignups: roundPercent(activatedDeviceSignups, totalSignups),
    },
    {
      stage: "Completed Payment",
      count: paidSignups,
      percentOfSignups: roundPercent(paidSignups, totalSignups),
    },
  ];

  // Plan breakdown
  const planMap = new Map<
    string,
    {
      slug: string;
      name: string;
      totalOrgs: number;
      paidOrgs: number;
      trialingOrgs: number;
      revenuePaise: number;
    }
  >();
  for (const plan of data.plans) {
    planMap.set(plan.slug, {
      slug: plan.slug,
      name: plan.name,
      totalOrgs: 0,
      paidOrgs: 0,
      trialingOrgs: 0,
      revenuePaise: 0,
    });
  }
  for (const sub of data.subscriptions) {
    const entry = planMap.get(sub.plan_slug) ?? {
      slug: sub.plan_slug,
      name: sub.plan_slug,
      totalOrgs: 0,
      paidOrgs: 0,
      trialingOrgs: 0,
      revenuePaise: 0,
    };
    entry.totalOrgs += 1;
    if (sub.status === "active") entry.paidOrgs += 1;
    if (sub.status === "trialing") entry.trialingOrgs += 1;
    planMap.set(sub.plan_slug, entry);
  }
  for (const payment of capturedPayments) {
    const slug = payment.plan_slug ?? "other";
    const entry = planMap.get(slug) ?? {
      slug,
      name: slug,
      totalOrgs: 0,
      paidOrgs: 0,
      trialingOrgs: 0,
      revenuePaise: 0,
    };
    entry.revenuePaise += payment.amount_paise || 0;
    planMap.set(slug, entry);
  }

  // Subscription status breakdown
  const statusCounts = new Map<string, number>();
  for (const sub of data.subscriptions) {
    statusCounts.set(sub.status, (statusCounts.get(sub.status) ?? 0) + 1);
  }
  const totalSubs = data.subscriptions.length;
  const statusBreakdown = Array.from(statusCounts.entries())
    .map(([status, count]) => ({
      status,
      count,
      sharePercent: roundPercent(count, totalSubs),
    }))
    .sort((a, b) => b.count - a.count);

  // Platform breakdown across downloads + devices
  const platformCounts = new Map<string, number>();
  for (const dl of rangeDownloads) {
    const key = (dl.platform || "web").toLowerCase();
    platformCounts.set(key, (platformCounts.get(key) ?? 0) + 1);
  }
  if (rangeDownloads.length === 0) {
    for (const dev of rangeDevices) {
      const key = (dev.platform || "pwa").toLowerCase();
      platformCounts.set(key, (platformCounts.get(key) ?? 0) + 1);
    }
  }
  const totalPlatformEvents = Array.from(platformCounts.values()).reduce(
    (s, n) => s + n,
    0
  );
  const platformBreakdown = Array.from(platformCounts.entries())
    .map(([platform, count]) => ({
      platform,
      count,
      sharePercent: roundPercent(count, totalPlatformEvents),
    }))
    .sort((a, b) => b.count - a.count);

  // City breakdown from outlets
  const cityOrgs = new Map<string, Set<string>>();
  const cityOutlets = new Map<string, number>();
  for (const outlet of data.outlets) {
    const city = outlet.city?.trim() || "Unspecified";
    cityOutlets.set(city, (cityOutlets.get(city) ?? 0) + 1);
    const set = cityOrgs.get(city) ?? new Set<string>();
    set.add(outlet.organization_id);
    cityOrgs.set(city, set);
  }
  const cityBreakdown = Array.from(cityOutlets.entries())
    .map(([city, outletsCount]) => ({
      city,
      outletsCount,
      orgsCount: cityOrgs.get(city)?.size ?? 0,
    }))
    .sort((a, b) => b.outletsCount - a.outletsCount)
    .slice(0, 8);

  return {
    dateRange: range,
    rangeStartIso: start ? start.toISOString() : null,
    kpis: {
      totalSignups,
      totalOrganizations: data.organizations.filter((o) =>
        isOnOrAfter(o.created_at, start)
      ).length,
      paidCustomers: paidOrgIdsInRange.size,
      activeSubscribers,
      trialingCustomers,
      complimentaryCustomers,
      totalRevenuePaise,
      subtotalRevenuePaise,
      gstCollectedPaise,
      estimatedMrrPaise,
      capturedPaymentsCount: capturedPayments.length,
      pendingPaymentsCount: rangePayments.filter(
        (p) => p.status === "created" || p.status === "authorized"
      ).length,
      failedPaymentsCount: rangePayments.filter((p) => p.status === "failed")
        .length,
      refundedPaymentsCount: rangePayments.filter(
        (p) => p.status === "refunded"
      ).length,
      totalDownloadEvents: rangeDownloads.length,
      uniqueDownloaders: uniqueDownloaderKeys.size,
      activeDevicesCount: data.devices.filter((d) => d.status === "active")
        .length,
      trialToPaidRatePercent: roundPercent(paidSignups, totalSignups),
      signupToDownloadRatePercent: roundPercent(downloadedSignups, totalSignups),
    },
    funnel,
    trend: buildTrendBuckets(range, rangeSignups, rangePayments, rangeDownloads, now),
    planBreakdown: Array.from(planMap.values()),
    statusBreakdown,
    platformBreakdown,
    cityBreakdown,
  };
}

/**
 * RFC-4180 CSV encoder with spreadsheet formula-injection neutralization.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...bodyLines].join("\r\n");
}
