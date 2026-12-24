import { describe, expect, it } from "vitest";
import { api, ApiError, buildPermissionCatalog } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_PERMISSION_KEYS,
  PermissionCatalogItemDtoSchema,
  PermissionKeySchema,
  PROPOSED_PERMISSION_KEYS,
} from "@/contracts";
import { setMockControls } from "../inject";
import { knownPermissions, PERMISSION_CATALOG_VERSION } from "../permission-catalog-data";
import { rawRequest, setupMockApi } from "./helpers";

setupMockApi();

describe("GET /api/v1/permissions contract", () => {
  describe("happy paths", () => {
    it("returns Qrew's flat catalog plus the proposed keys, each key once", async () => {
      const { status, body } = await rawRequest("/permissions");
      expect(status).toBe(200);

      const items = PermissionCatalogItemDtoSchema.array().parse(body);
      expect(await api.permissionCatalog.list()).toEqual(items);

      const keys = items.map((item) => item.key);
      expect(new Set(keys).size).toBe(keys.length);
      expect(keys.every((key) => PermissionKeySchema.safeParse(key).success)).toBe(true);
      expect(keys).toEqual(expect.arrayContaining(["office.commerce.product.read", "office.profile.read"]));
      expect(keys).toEqual(expect.arrayContaining([...PROPOSED_PERMISSION_KEYS]));
      expect(keys).toEqual(expect.arrayContaining(Object.values(OFFICE_PERMISSION_KEYS)));
    });

    it("serves the 5.2.0 catalog with the wallet, expense, receipt, finance, files and invoice keys", async () => {
      expect(PERMISSION_CATALOG_VERSION).toBe("5.2.0");
      const items = await api.permissionCatalog.list();
      expect(items.map((item) => item.key)).toEqual(
        expect.arrayContaining([
          "office.wallet.read",
          "office.wallet.read_all",
          "office.expense.read_all",
          "office.requisition.read_all",
          "office.requisition.approve",
          "office.expense.create",
          "office.expense.receipt.upload",
          "office.finance.ledger.read",
          "office.finance.payment_methods.manage",
          "office.ops.file.stages.configure",
          "office.invoice.read",
          "office.invoice.file.create",
          "office.invoice_template.publish",
        ])
      );
      expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
      expect(items.filter((item) => item.key.startsWith("office.finance.invoice"))).toEqual([]);
    });

    it("groups the list by scope and module", async () => {
      const catalog = buildPermissionCatalog(await api.permissionCatalog.list());
      expect(catalog.scopes.map((s) => s.id)).toEqual(["platform", "tenant", "office", "shared"]);
    });
  });

  describe("edge cases", () => {
    it("returns an empty list when ?mock_empty=1 is active", async () => {
      setMockControls({ empty: true });
      const { status, body } = await rawRequest("/permissions");
      expect(status).toBe(200);
      expect(body).toEqual([]);
    });

    it("drops keys saved in the old grammar, and repeats", () => {
      expect(knownPermissions(["office:ecommerce:products:read", "office.profile.read", "office.profile.read"])).toEqual([
        "office.profile.read",
      ]);
    });
  });

  describe("error cases", () => {
    it("propagates an injected error and recovers", async () => {
      setMockControls({ errorStatus: 401 });
      const { status, body } = await rawRequest("/permissions");
      expect(status).toBe(401);
      expect(ApiErrorSchema.safeParse(body).success).toBe(true);
      await expect(api.permissionCatalog.list()).rejects.toBeInstanceOf(ApiError);

      setMockControls(null);
      await expect(api.permissionCatalog.list()).resolves.not.toHaveLength(0);
    });
  });
});
