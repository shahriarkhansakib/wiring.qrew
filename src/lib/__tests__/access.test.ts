import { describe, expect, it } from "vitest";
import { type AccessSnapshotDto } from "@/contracts";
import { can, scopeCovers, moduleOfPermission } from "../access";
import { SEED_IDS } from "../seed-ids";

const ISSUED_AT = "2026-12-12T10:00:00.000Z";
const EXPIRES_AT = "2026-12-12T10:15:00.000Z";
const BEFORE_EXPIRY = Date.parse("2026-12-12T10:05:00.000Z");
const AT_EXPIRY = Date.parse(EXPIRES_AT);
const AFTER_EXPIRY = Date.parse("2026-12-12T10:20:00.000Z");

function makeSnapshot(overrides: Partial<AccessSnapshotDto> = {}): AccessSnapshotDto {
  return {
    catalogVersion: "1.0.0",
    subject: {
      userId: SEED_IDS.user.rafiq,
      email: "rafiq@qrew.io",
      name: "Rafiqul Islam",
    },
    grants: [
      {
        scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
        permissions: [
          "tenant:read",
          "tenant.role.create",
          "office.ops.file.update",
          "office.invoice_template.rows",
        ],
      },
      {
        scope: {
          type: "office",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
        },
        permissions: ["office.client.read"],
      },
      {
        scope: {
          type: "member",
          tenantId: SEED_IDS.tenant.sst,
          officeId: SEED_IDS.office.chittagong,
          userId: SEED_IDS.user.rafiq,
        },
        permissions: ["office.workspace.task.read"],
      },
    ],
    entitlements: [
      {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
        modules: ["ops_files", "products", "clients"],
      },
      {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.mongla,
        modules: ["ops_files"],
      },
    ],
    issuedAt: ISSUED_AT,
    expiresAt: EXPIRES_AT,
    ...overrides,
  };
}

describe("moduleOfPermission", () => {
  describe("happy paths", () => {
    it.each([
      ["office.member.add", "members"],
      ["office.role.grant_permission", "roles"],
      ["office.commerce.courier.book", "delivery"],
      ["office.requisition.approve", "wallets"],
      ["office.invoice.general.create", "invoices"],
      ["office.invoice_template.layout", "invoice_templates"],
    ] as const)("%s needs %s", (permission, moduleKey) => {
      expect(moduleOfPermission(permission)).toBe(moduleKey);
    });
  });

  describe("edge cases", () => {
    it.each(["office.member.read", "office.role.read", "office.settings.update", "office.custom_field.create"])(
      "%s is core",
      (permission) => expect(moduleOfPermission(permission)).toBeNull()
    );
  });

  describe("error cases", () => {
    it("treats an unknown key as needing no module (the grant check still applies)", () => {
      expect(moduleOfPermission("office.future.thing")).toBeNull();
    });
  });
});

describe("access engine (scopeCovers & can)", () => {
  describe("happy paths", () => {
    it("allows access when grant, entitlement, and expiry all match", () => {
      const snapshot = makeSnapshot();
      expect(
        can(
          snapshot,
          "office.client.read",
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: true });
    });

    it("allows a tenant grant on tenant targets only, never on an office or department", () => {
      const snapshot = makeSnapshot();
      expect(
        can(snapshot, "tenant:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, BEFORE_EXPIRY)
      ).toEqual({ allowed: true });
      expect(
        can(
          snapshot,
          "office.ops.file.update",
          { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.mongla },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: false, reason: "no-grant" });
      expect(
        can(
          snapshot,
          "office.ops.file.update",
          {
            type: "department",
            tenantId: SEED_IDS.tenant.sst,
            officeId: SEED_IDS.office.chittagong,
            departmentId: SEED_IDS.department.chittagongOps,
          },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: false, reason: "no-grant" });
    });

    it("allows platform grant to cover all downstream scopes and matches UUIDs case-insensitively", () => {
      const platformSnapshot = makeSnapshot({
        grants: [{ scope: { type: "platform" }, permissions: ["office.ops.file.update"] }],
        entitlements: [
          {
            tenantId: SEED_IDS.tenant.apex,
            officeId: SEED_IDS.office.dhaka,
            modules: ["ops_files"],
          },
        ],
      });
      expect(
        can(
          platformSnapshot,
          "office.ops.file.update",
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
          { type: "tenant", tenantId: SEED_IDS.tenant.sst }
        )
      ).toBe(true);
    });
  });

  describe("edge cases", () => {
    it("fails closed with reason 'expired' at and after expiresAt", () => {
      const snapshot = makeSnapshot();
      expect(
        can(snapshot, "tenant:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, AT_EXPIRY)
      ).toEqual({ allowed: false, reason: "expired" });
      expect(
        can(snapshot, "tenant:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, AFTER_EXPIRY)
      ).toEqual({ allowed: false, reason: "expired" });
    });

    it("fails closed with reason 'no-grant' for cross-tenant office checks", () => {
      const snapshot = makeSnapshot();
      expect(
        can(
          snapshot,
          "office.ops.file.update",
          { type: "office", tenantId: SEED_IDS.tenant.apex, officeId: SEED_IDS.office.dhaka },
          BEFORE_EXPIRY
        )
      ).toEqual({ allowed: false, reason: "no-grant" });
    });

    it("gates invoice keys on the invoices module and template keys on invoice_templates", () => {
      const office = { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong } as const;
      const snapshot = makeSnapshot({
        grants: [{ scope: office, permissions: ["office.invoice.read", "office.invoice_template.read"] }],
        entitlements: [{ tenantId: office.tenantId, officeId: office.officeId, modules: ["invoices"] }],
      });

      expect(can(snapshot, "office.invoice.read", office, BEFORE_EXPIRY)).toEqual({ allowed: true });
      expect(can(snapshot, "office.invoice_template.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
    });

    it("fails closed with reason 'not-entitled' when the office lacks the atomic module and tolerates unknown keys", () => {
      const office = { type: "office", tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong } as const;
      const emptyModulesSnap = makeSnapshot({
        grants: [
          {
            scope: office,
            permissions: [
              "office.commerce.product.read",
              "office.commerce.stock.read",
              "office.commerce.order.read",
              "office.ops.file.read",
              "office.custom_field.read",
              "office.invoice_template.read",
              "office.client.read",
            ],
          },
        ],
        entitlements: [{ tenantId: office.tenantId, officeId: office.officeId, modules: [] }],
      });

      expect(can(emptyModulesSnap, "office.commerce.product.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
      expect(can(emptyModulesSnap, "office.commerce.stock.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
      expect(can(emptyModulesSnap, "office.commerce.order.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
      expect(can(emptyModulesSnap, "office.ops.file.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
      // One custom field key covers several entities, so it needs no module of its own.
      expect(can(emptyModulesSnap, "office.custom_field.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: true,
      });
      expect(
        can(emptyModulesSnap, "office.invoice_template.read", office, BEFORE_EXPIRY)
      ).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
      expect(can(emptyModulesSnap, "office.client.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
      expect(
        can(emptyModulesSnap, "office.client.read", office, BEFORE_EXPIRY, {
          requiredModule: "clients",
        })
      ).toEqual({ allowed: false, reason: "not-entitled" });

      // Unknown future keys in `modules` are tolerated and each permission passes when its own key is present.
      const atomicSnap = makeSnapshot({
        grants: emptyModulesSnap.grants,
        entitlements: [
          {
            tenantId: office.tenantId,
            officeId: office.officeId,
            modules: ["products", "future_module_v2"],
          },
        ],
      });
      expect(can(atomicSnap, "office.commerce.product.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: true,
      });
      expect(can(atomicSnap, "office.commerce.order.read", office, BEFORE_EXPIRY)).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
    });

    it("needs the wallets, expenses or finances module for their permission keys", () => {
      const office = { type: "office" as const, tenantId: SEED_IDS.tenant.sst, officeId: SEED_IDS.office.chittagong };
      const keys = [
        "office.wallet.read",
        "office.requisition.approve",
        "office.expense.create",
        "office.expense_category.read",
        "office.finance.ledger.read",
        "office.finance.payment_methods.manage",
      ];
      const snapshot = makeSnapshot({
        grants: [{ scope: office, permissions: keys }],
        entitlements: [{ tenantId: office.tenantId, officeId: office.officeId, modules: [] }],
      });
      for (const key of keys) {
        expect(can(snapshot, key, office, BEFORE_EXPIRY)).toEqual({ allowed: false, reason: "not-entitled" });
      }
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
        can(null, "tenant:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, BEFORE_EXPIRY)
      ).toEqual({ allowed: false, reason: "loading" });
      expect(
        can(undefined, "platform:tenants:read", { type: "platform" }, BEFORE_EXPIRY)
      ).toEqual({ allowed: false, reason: "loading" });
    });

    it("fails closed with reason 'expired' when expiresAt is malformed", () => {
      const badSnapshot = makeSnapshot({ expiresAt: "not-a-timestamp" });
      expect(
        can(badSnapshot, "tenant:read", { type: "tenant", tenantId: SEED_IDS.tenant.sst }, BEFORE_EXPIRY)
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
