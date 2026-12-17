import crypto from "node:crypto";

export interface LicenseTokenPayload {
  lic_id: string;
  org_id: string;
  outlet_id: string | null;
  device_id: string | null;
  sub_id: string | null;
  entitlement: "trial" | "paid" | "complimentary";
  status: "active" | "grace" | "expired" | "revoked";
  max_outlets: number;
  max_devices: number;
  offline_validity_hours: number;
  grace_period_days: number;
  /** Customers must NEVER be locked out of exporting their historical records. */
  allow_data_export: true;
  iat: number;
  exp: number;
  kid: string;
}

export interface LicenseKeyPair {
  privateKeyPem: string;
  publicKeyPem: string;
}

export function generateEd25519KeyPair(): LicenseKeyPair {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
  return {
    privateKeyPem: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
}

function normalizePem(raw?: string): string | null {
  if (!raw || !raw.trim()) return null;
  return raw.replace(/\\n/g, "\n").trim();
}

export function getConfiguredSigningKeys(): {
  privateKeyPem: string | null;
  publicKeyPem: string | null;
  keyId: string;
} {
  return {
    privateKeyPem: normalizePem(process.env.LICENSE_SIGNING_PRIVATE_KEY_PEM),
    publicKeyPem: normalizePem(process.env.LICENSE_SIGNING_PUBLIC_KEY_PEM),
    keyId: process.env.LICENSE_SIGNING_KEY_ID?.trim() || "v1",
  };
}

export function signLicensePayload(
  payload: LicenseTokenPayload,
  privateKeyPem: string
): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = crypto.sign(
    null,
    Buffer.from(encodedPayload, "utf8"),
    crypto.createPrivateKey(privateKeyPem)
  );
  return `${encodedPayload}.${signature.toString("base64url")}`;
}

export interface VerifyLicenseResult {
  valid: boolean;
  reason?: string;
  payload?: LicenseTokenPayload;
}

export function verifyLicenseToken(
  token: string,
  publicKeyPem: string,
  now: Date = new Date()
): VerifyLicenseResult {
  if (!token || !publicKeyPem) {
    return { valid: false, reason: "missing_token_or_key" };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "malformed_token" };
  }

  const [encodedPayload, encodedSignature] = parts;

  try {
    const signatureValid = crypto.verify(
      null,
      Buffer.from(encodedPayload, "utf8"),
      crypto.createPublicKey(publicKeyPem),
      Buffer.from(encodedSignature, "base64url")
    );

    if (!signatureValid) {
      return { valid: false, reason: "invalid_signature" };
    }

    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as LicenseTokenPayload;

    if (payload.status === "revoked") {
      return { valid: false, reason: "license_revoked", payload };
    }

    const nowSec = Math.floor(now.getTime() / 1000);
    const graceEndSec = payload.exp + payload.grace_period_days * 86400;

    if (nowSec > graceEndSec) {
      return { valid: false, reason: "license_expired", payload };
    }

    return { valid: true, payload };
  } catch {
    return { valid: false, reason: "verification_error" };
  }
}

export interface EntitlementEvaluation {
  effectiveStatus: "active" | "grace" | "expired" | "revoked";
  canBill: boolean;
  canExportData: true;
  inGracePeriod: boolean;
  daysUntilExpiry: number;
  graceDaysRemaining: number;
}

export function evaluateEntitlement(
  params: {
    status: "active" | "grace" | "expired" | "revoked";
    expiresAt: string;
    gracePeriodDays: number;
  },
  now: Date = new Date()
): EntitlementEvaluation {
  if (params.status === "revoked") {
    return {
      effectiveStatus: "revoked",
      canBill: false,
      canExportData: true,
      inGracePeriod: false,
      daysUntilExpiry: 0,
      graceDaysRemaining: 0,
    };
  }

  const msPerDay = 86400000;
  const expiresMs = new Date(params.expiresAt).getTime();
  const nowMs = now.getTime();
  const graceEndMs = expiresMs + params.gracePeriodDays * msPerDay;

  if (nowMs <= expiresMs) {
    return {
      effectiveStatus: "active",
      canBill: true,
      canExportData: true,
      inGracePeriod: false,
      daysUntilExpiry: Math.ceil((expiresMs - nowMs) / msPerDay),
      graceDaysRemaining: params.gracePeriodDays,
    };
  }

  if (nowMs <= graceEndMs && params.gracePeriodDays > 0) {
    return {
      effectiveStatus: "grace",
      canBill: true,
      canExportData: true,
      inGracePeriod: true,
      daysUntilExpiry: 0,
      graceDaysRemaining: Math.ceil((graceEndMs - nowMs) / msPerDay),
    };
  }

  return {
    effectiveStatus: "expired",
    canBill: false,
    canExportData: true,
    inGracePeriod: false,
    daysUntilExpiry: 0,
    graceDaysRemaining: 0,
  };
}

export interface SoftwareAccessResult {
  allowed: boolean;
  reason:
    | "active"
    | "complimentary"
    | "demo_engine"
    | "payment_required"
    | "expired"
    | "suspended";
}

export type LiveSubscriptionStatus = "active" | "expired" | "none";

export function computeLiveSubscriptionStatus(
  sub: {
    status?: string | null;
    current_period_end?: string | null;
  } | null | undefined,
  now: Date = new Date()
): LiveSubscriptionStatus {
  if (!sub) return "none";

  const status = sub.status ?? "none";
  if (status === "active" || status === "complimentary") {
    if (!sub.current_period_end) {
      return status === "complimentary" ? "active" : "expired";
    }
    const endMs = new Date(sub.current_period_end).getTime();
    return Number.isFinite(endMs) && endMs > now.getTime() ? "active" : "expired";
  }

  if (status === "expired" || status === "cancelled" || status === "past_due") {
    return "expired";
  }

  return "none";
}

export function hasActiveSoftwareAccess(
  params: {
    isPlatformAdmin?: boolean;
    orgStatus?: string | null;
    subscriptionStatus?: string | null;
    trialClaimed?: boolean | null;
    trialEndsAt?: string | null;
    currentPeriodEnd?: string | null;
    licenseStatus?: string | null;
    licenseExpiresAt?: string | null;
  },
  now: Date = new Date()
): SoftwareAccessResult {
  if (params.isPlatformAdmin) {
    return { allowed: true, reason: "demo_engine" };
  }

  if (params.orgStatus && params.orgStatus !== "active") {
    return { allowed: false, reason: "suspended" };
  }

  if (params.licenseStatus === "revoked" || params.licenseStatus === "expired") {
    return {
      allowed: false,
      reason: params.licenseStatus === "expired" ? "expired" : "payment_required",
    };
  }

  const nowMs = now.getTime();
  const subStatus = params.subscriptionStatus ?? "none";

  if (subStatus === "complimentary") {
    if (!params.currentPeriodEnd) {
      return { allowed: true, reason: "complimentary" };
    }
    const endMs = new Date(params.currentPeriodEnd).getTime();
    if (Number.isFinite(endMs) && endMs > nowMs) {
      return { allowed: true, reason: "complimentary" };
    }
    return { allowed: false, reason: "expired" };
  }

  if (subStatus === "active") {
    const endIso = params.currentPeriodEnd || params.licenseExpiresAt;
    if (!endIso) {
      return { allowed: false, reason: "payment_required" };
    }
    const endMs = new Date(endIso).getTime();
    if (Number.isFinite(endMs) && endMs > nowMs) {
      return { allowed: true, reason: "active" };
    }
    return { allowed: false, reason: "expired" };
  }

  if (subStatus === "expired" || subStatus === "cancelled" || subStatus === "past_due") {
    return { allowed: false, reason: "expired" };
  }

  return { allowed: false, reason: "payment_required" };
}
