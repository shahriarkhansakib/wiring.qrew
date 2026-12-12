import { describe, expect, it } from "vitest";
import { PERMISSION_CATALOG_VERSION, type AccessSnapshotDto } from "@/contracts";
import { can, scopeCovers } from "../access";
import { SEED_IDS } from "../seed-ids";

const ISSUED_AT = "2026-12-12T10:00:00.000Z";
const EXPIRES_AT = "2026-12-12T10:15:00.000Z";
const BEFORE_EXPIRY = Date.parse("2026-12-12T10:05:00.000Z");
const AT_EXPIRY = Date.parse(EXPIRES_AT);
const AFTER_EXPIRY = Date.parse("2026-12-12T10:20:00.000Z");

function makeSnapshot(overrides: Partial<AccessSnapshotDto> = {}): AccessSnapshotDto {
  return {
    catalogVersion: PERMISSION_CATALOG_VERSION,
    subject: {
      userId: SEED_IDS.user.rafiq,
      email: "rafiq@qrew.io",
      name: "Rafiqul Islam",
    },
    grants: [
      {
        scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
        permissions: [
          "tenant:organization:read",
          "tenant:roles:create",
          "office:files:manage",
          "office:invoices:author_formulas",
        ],
      },
      {
        scope: {
          type: "office",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        },
        permissions: ["office:clients:read"],
      },
      {
        scope: {
          type: "member",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
          userId: SEED_IDS.user.rafiq,
        },
        permissions: ["member:tasks:read"],
      },
    ],
    entitlements: [
      {
        tenantId: SEED_IDS.tenant.sst,
        planKey: "Enterprise",
        features: ["Custom RBAC Role Matrix Builder", "Advanced Dynamic Formula Invoicing"],
      },
    ],
    issuedAt: ISSUED_AT,
    expiresAt: EXPIRES_AT,
    ...overrides,
  };
}

describe("access engine (scopeCovers & can)", () => {
  describe("happy paths", () => {
    it("allows access when grant, entitlement, and expiry all match", () => {
      const snapshot = makeSnapshot();
      expect(
        can(
          snapshot,
          "office:clients:read",
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: true });
    });

    it("allows parent tenant grant to cover child office and department in the same tenant", () => {
      const snapshot = makeSnapshot();
      expect(
        can(
          snapshot,
          "office:files:manage",
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.mongla },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: true });
      expect(
        can(
          snapshot,
          "office:files:manage",
          {
            type: "department",
            tenantId: SEED_IDS.tenant.sst,
            officeId: SEED_IDS.office.chittagong,
            departmentId: SEED_IDS.department.chittagongOps,
          },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: true });
    });

    it("allows platform grant to cover all downstream scopes and matches UUIDs case-insensitively", () => {
      const platformSnapshot = makeSnapshot({
        grants: [{ scope: { type: "platform" }, permissions: ["office:files:manage"] }],
      });
      expect(
        can(
          platformSnapshot,
          "office:files:manage",
          {
            type: "office",
            tenantId: SEED_IDS.tenant.apex.toUpperCase(),
            officeId: SEED_IDS.office.dhaka.toUpperCase(),
          },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: true });

      expect(
        scopeCovers(
          { type: "tenant", tenantId: SEED_IDS.tenant.sst.toUpperCase() },
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong }
        )
      ).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("fails closed with reason 'expired' at and after expiresAt", () => {
      const snapshot = makeSnapshot();
      expect(
        can(snapshot, "tenant:organization:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, AT_EXPIRY)
      ).toEqual({ allowed: false, reason: "expired" });
      expect(
        can(snapshot, "tenant:organization:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, AFTER_EXPIRY)
      ).toEqual({ allowed: false, reason: "expired" });
    });

    it("fails closed with reason 'no-grant' for cross-tenant office checks", () => {
      const snapshot = makeSnapshot();
      expect(
        can(
          snapshot,
          "office:files:manage",
          { type: "office", tenantId: SEED_IDS.tenant.apex, officeId: SEED_IDS.office.dhaka },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: false, reason: "no-grant" });
    });

    it("fails closed with reason 'not-entitled' when plan feature is missing", () => {
      const snapshot = makeSnapshot({
        entitlements: [{ tenantId: SEED_IDS.tenant.sst, planKey: "Starter", features: [] }],
      });
      expect(
        can(
          snapshot,
          "office:invoices:author_formulas",
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: false, reason: "not-entitled" });

      expect(
        can(snapshot, "tenant:roles:create", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, BEFORE_EXPIRY)
      ).toEqual({ allowed: false, reason: "not-entitled" });

      expect(
        can(
          snapshot,
          "office:clients:read",
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong },
          BEFORE_EXPIRY,
          { requiredFeature: "Dedicated Account Manager & 99.99% SLA" }
        )
      ).toEqual({ allowed: false, reason: "not-entitled" });
    });

    it("never allows lower scopes to cover parent scopes or mismatched member scopes", () => {
      expect(
        scopeCovers(
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong },
          { type: "tenant", tenantId: SEED_IDS.tenant.sst }
        )
      ).toBe(false);
      expect(
        scopeCovers(
          { type: "member", tenantId: SEED_IDS.tenant.sst, userId: SEED_IDS.user.rafiq },
          { type: "member", userId: SEED_IDS.user.rafiq }
        )
      ).toBe(false);
    });
  });

  describe("error cases", () => {
    it("fails closed with reason 'loading' when snapshot is null or undefined", () => {
      expect(
        can(null, "tenant:organization:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, BEFORE_EXPIRY)
      ).toEqual({ allowed: false, reason: "loading" });
      expect(
        can(undefined, "platform:tenants:read", { type: "platform" }, BEFORE_EXPIRY)
      ).toEqual({ allowed: false, reason: "loading" });
    });

    it("fails closed with reason 'expired' when expiresAt is malformed", () => {
      const badSnapshot = makeSnapshot({ expiresAt: "not-a-timestamp" });
      expect(
        can(badSnapshot, "tenant:organization:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, BEFORE_EXPIRY)
      ).toEqual({ allowed: false, reason: "expired" });
    });

    it("fails closed with reason 'no-grant' for ungranted permissions", () => {
      const snapshot = makeSnapshot();
      expect(
        can(snapshot, "platform:tenants:delete", { type: "platform" }, BEFORE_EXPIRY)
      ).toEqual({ allowed: false, reason: "no-grant" });
    });
  });
});
