import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  evaluateEntitlement,
  generateEd25519KeyPair,
  signLicensePayload,
  verifyLicenseToken,
  type LicenseTokenPayload,
} from "../src/lib/licensing.ts";

describe("Ed25519 software licensing & entitlement evaluation", () => {
  const keys = generateEd25519KeyPair();
  const otherKeys = generateEd25519KeyPair();

  const basePayload: LicenseTokenPayload = {
    lic_id: "lic-1",
    org_id: "org-1",
    outlet_id: "outlet-1",
    device_id: "dev-1",
    sub_id: "sub-1",
    entitlement: "trial",
    status: "active",
    max_outlets: 3,
    max_devices: 6,
    offline_validity_hours: 168,
    grace_period_days: 7,
    allow_data_export: true,
    iat: Math.floor(new Date("2026-12-03T00:00:00Z").getTime() / 1000),
    exp: Math.floor(new Date("2027-02-01T00:00:00Z").getTime() / 1000),
    kid: "v1",
  };

  it("signs with private key and verifies offline with matching public key", () => {
    const token = signLicensePayload(basePayload, keys.privateKeyPem);
    const result = verifyLicenseToken(
      token,
      keys.publicKeyPem,
      new Date("2026-12-15T00:00:00Z")
    );

    assert.equal(result.valid, true);
    assert.equal(result.payload?.org_id, "org-1");
    assert.equal(result.payload?.allow_data_export, true);
  });

  it("rejects tampered tokens and mismatched public keys", () => {
    const token = signLicensePayload(basePayload, keys.privateKeyPem);
    const [payloadPart, sigPart] = token.split(".");
    const tampered = `${payloadPart}x.${sigPart}`;

    assert.equal(
      verifyLicenseToken(tampered, keys.publicKeyPem).valid,
      false
    );
    assert.equal(
      verifyLicenseToken(token, otherKeys.publicKeyPem).valid,
      false
    );
  });

  it("honors grace period after expiry and blocks billing once grace ends while keeping data export enabled", () => {
    const activeEval = evaluateEntitlement(
      {
        status: "active",
        expiresAt: "2027-02-01T00:00:00Z",
        gracePeriodDays: 7,
      },
      new Date("2027-01-20T00:00:00Z")
    );
    assert.equal(activeEval.effectiveStatus, "active");
    assert.equal(activeEval.canBill, true);
    assert.equal(activeEval.canExportData, true);

    const graceEval = evaluateEntitlement(
      {
        status: "active",
        expiresAt: "2027-02-01T00:00:00Z",
        gracePeriodDays: 7,
      },
      new Date("2027-02-04T00:00:00Z")
    );
    assert.equal(graceEval.effectiveStatus, "grace");
    assert.equal(graceEval.inGracePeriod, true);
    assert.equal(graceEval.canBill, true);
    assert.equal(graceEval.canExportData, true);

    const expiredEval = evaluateEntitlement(
      {
        status: "active",
        expiresAt: "2027-02-01T00:00:00Z",
        gracePeriodDays: 7,
      },
      new Date("2027-02-12T00:00:00Z")
    );
    assert.equal(expiredEval.effectiveStatus, "expired");
    assert.equal(expiredEval.canBill, false);
    assert.equal(expiredEval.canExportData, true);

    const revokedEval = evaluateEntitlement(
      {
        status: "revoked",
        expiresAt: "2027-02-01T00:00:00Z",
        gracePeriodDays: 7,
      },
      new Date("2027-01-10T00:00:00Z")
    );
    assert.equal(revokedEval.effectiveStatus, "revoked");
    assert.equal(revokedEval.canBill, false);
    assert.equal(revokedEval.canExportData, true);
  });
});
