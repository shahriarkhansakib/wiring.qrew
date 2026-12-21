import { describe, expect, it } from "vitest";
import {
  ACTIVE_OFFICE_MODULE_KEYS,
  AnyOfficeModuleKeySchema,
  OFFICE_MODULE_DEPENDENCIES,
  OfficeModuleKeySchema,
  type AccessSnapshotDto,
} from "@/contracts";
import qrewPermissions from "@/mocks/qrew-permissions.json";
import { can } from "../access";
import { evaluateRoutePolicy, getRoutePolicy, ROUTE_POLICIES } from "../route-policies";
import { ACCESS_SEED } from "../seed/access";
import { SEED_IDS } from "../seed-ids";
import { migrateRenamedOfficePermissions, upgradeLegacyOfficeRoles } from "../store/access/roles";
import type { RoleDefinition } from "../types/access";

const NOW = Date.parse("2026-12-10T00:00:00.000Z");
const tenantId = SEED_IDS.tenant.sst;
const officeId = SEED_IDS.office.chittagong;

function snapshotWith(permissions: string[], modules: string[]): AccessSnapshotDto {
  return {
    catalogVersion: "3.0.0",
    subject: { userId: SEED_IDS.user.sakib, email: "sakib@qrew.io", name: "Sakib" },
    grants: [{ scope: { type: "office", tenantId, officeId }, permissions }],
    entitlements: [{ tenantId, officeId, modules }],
    issuedAt: "2026-12-10T00:00:00.000Z",
    expiresAt: "2026-12-10T01:00:00.000Z",
  };
}

function checkClients(snapshot: AccessSnapshotDto) {
  return evaluateRoutePolicy(
    getRoutePolicy("office", "clients"),
    snapshot,
    { tenantId, officeId, officeMode: "ecommerce" },
    NOW
  );
}

describe("clients module (Qrew#95)", () => {
  describe("happy paths", () => {
    it("lets a member with office.client.read open Clients when the clients module is enabled", () => {
      expect(checkClients(snapshotWith(["office.client.read"], ["clients"]))).toEqual({ allowed: true });
    });

    it("lists clients as a module, with orders depending on it", () => {
      expect(ACTIVE_OFFICE_MODULE_KEYS).toContain("clients");
      expect(OFFICE_MODULE_DEPENDENCIES.orders).toContain("clients");
      expect(OFFICE_MODULE_DEPENDENCIES.clients).toEqual([]);
    });

    it("exposes the Clients permission group in the mock catalog", () => {
      const keys = qrewPermissions.filter((p) => p.moduleKey === "Clients").map((p) => p.key);
      expect(keys).toEqual([
        "office.client.read",
        "office.client.create",
        "office.client.update",
        "office.client.archive",
        "office.client.import",
        "office.client.export",
      ]);
    });
  });

  describe("edge cases", () => {
    it("denies Clients on an empty module list", () => {
      expect(checkClients(snapshotWith(["office.client.read"], []))).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
    });

    it("does not crash on an unknown future module key in the access snapshot", () => {
      const snapshot = snapshotWith(["office.client.read"], ["clients", "future_module_v9"]);
      expect(checkClients(snapshot)).toEqual({ allowed: true });
    });

    it("renames old office.crm.contact.* keys and drops the removed CRM keys", () => {
      expect(
        migrateRenamedOfficePermissions([
          "office.crm.contact.read",
          "office.crm.deal.read",
          "office.crm.pipeline.update",
          "office.crm.activity.log",
          "office.ops.file.read",
          "office.client.read",
        ])
      ).toEqual(["office.client.read", "office.ops.file.read"]);
    });

    it("migrates office roles saved in browser storage with the old keys", () => {
      const stored: RoleDefinition[] = [
        {
          id: "custom-role",
          key: "custom",
          name: "Custom",
          permissions: ["office.crm.contact.read", "office.crm.contact.archive"],
        } as RoleDefinition,
      ];
      const [role] = upgradeLegacyOfficeRoles(stored);
      expect(role.permissions).toEqual(["office.client.read", "office.client.archive"]);
    });

    it("replaces the old invoice keys in saved office roles and drops the removed send key", () => {
      const [role] = upgradeLegacyOfficeRoles([
        {
          id: "custom-role",
          key: "custom",
          name: "Custom",
          permissions: [
            "office.finance.invoice.read",
            "office.finance.invoice.issue",
            "office.finance.invoice.send",
            "office.finance.invoice_template.author_formula",
          ],
        } as RoleDefinition,
      ]);
      expect(role.permissions).toEqual([
        "office.invoice.read",
        "office.invoice.general.issue",
        "office.invoice_template.rows",
      ]);
    });

    it("seeds no role with an office.crm.* permission", () => {
      const all = (ACCESS_SEED.roles.office ?? []).flatMap((role) => role.permissions);
      expect(all.filter((perm) => perm.startsWith("office.crm."))).toEqual([]);
      expect(all).toContain("office.client.read");
    });
  });

  describe("error cases", () => {
    it("refuses the old customers and crm module keys", () => {
      expect(OfficeModuleKeySchema.safeParse("customers").success).toBe(false);
      expect(OfficeModuleKeySchema.safeParse("crm").success).toBe(false);
      expect(AnyOfficeModuleKeySchema.safeParse("crm").success).toBe(false);
      expect(OfficeModuleKeySchema.safeParse("clients").success).toBe(true);
    });

    it("denies office.client.read without the clients module", () => {
      expect(checkClients(snapshotWith(["office.client.read"], ["orders"]))).toEqual({
        allowed: false,
        reason: "not-entitled",
      });
      expect(
        can(snapshotWith(["office.client.read"], []), "office.client.read", { type: "office", tenantId, officeId }, NOW, {
          requiredModule: "clients",
        })
      ).toEqual({ allowed: false, reason: "not-entitled" });
    });

    it("denies the old office.crm.contact.read key", () => {
      expect(checkClients(snapshotWith(["office.crm.contact.read"], ["clients"]))).toEqual({
        allowed: false,
        reason: "no-grant",
      });
    });

    it("keeps no office.crm.* key in the route policies or the permission catalog", () => {
      expect(JSON.stringify(ROUTE_POLICIES)).not.toContain("office.crm.");
      expect(qrewPermissions.some((p) => p.key.startsWith("office.crm."))).toBe(false);
    });
  });
});
