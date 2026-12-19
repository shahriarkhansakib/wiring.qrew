import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import { ACTIVE_OFFICE_MODULE_KEYS, ApiErrorSchema, OfficeModuleDtoSchema } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Office Modules MSW contract", () => {
  describe("happy paths", () => {
    it("lists all 15 active modules, disables a leaf module (204), and re-enables it (200)", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.rafiq);

      const initial = OfficeModuleDtoSchema.array().parse(
        await api.office.modules.listOfficeModules(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      );
      expect(initial.map((m) => m.moduleKey)).toEqual([...ACTIVE_OFFICE_MODULE_KEYS]);

      const deleted = await api.office.modules.disableOfficeModule(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "suppliers"
      );
      expect(deleted).toBeUndefined();

      const afterDisable = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(afterDisable.map((m) => m.moduleKey)).not.toContain("suppliers");

      const snapDisabled = await api.account.getAccessSnapshot();
      const chittagongDisabled = snapDisabled.entitlements.find(
        (e) => e.officeId === SEED_IDS.office.chittagong
      );
      expect(chittagongDisabled?.modules).not.toContain("suppliers");

      const enabled = OfficeModuleDtoSchema.parse(
        await api.office.modules.enableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "suppliers"
        )
      );
      expect(enabled.moduleKey).toBe("suppliers");
      expect(enabled.enabledBy).not.toBeNull();

      const snapEnabled = await api.account.getAccessSnapshot();
      const chittagongEnabled = snapEnabled.entitlements.find(
        (e) => e.officeId === SEED_IDS.office.chittagong
      );
      expect(chittagongEnabled?.modules).toContain("suppliers");
    });
  });

  describe("edge cases", () => {
    it("treats enabling an already-enabled module as idempotent and allows disabling a full dependency chain", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const first = OfficeModuleDtoSchema.parse(
        await api.office.modules.enableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "products"
        )
      );
      expect(first.moduleKey).toBe("products");

      const list = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(list).toHaveLength(ACTIVE_OFFICE_MODULE_KEYS.length);

      for (const key of ["channels", "orders", "inventory", "suppliers", "products"] as const) {
        await api.office.modules.disableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          key
        );
      }

      const afterChain = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(afterChain.map((m) => m.moduleKey)).not.toContain("products");
    });
  });

  describe("error cases", () => {
    it("returns 403 FORBIDDEN when the active user lacks office.module.* permissions", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.nusrat);

      await expect(
        api.office.modules.listOfficeModules(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);

      await expect(
        api.office.modules.enableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "suppliers"
        )
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);

      await expect(
        api.office.modules.disableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "suppliers"
        )
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);
    });

    it("returns 404 MODULE_NOT_FOUND for an unknown or reserved moduleKey", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.rafiq);

      for (const badKey of ["unknown_module", "analytics"] as const) {
        const putRes = await rawRequest(
          `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/${badKey}`,
          { method: "PUT" }
        );
        expect(putRes.status).toBe(404);
        expect(ApiErrorSchema.parse(putRes.body).error.code).toBe("MODULE_NOT_FOUND");

        const delRes = await rawRequest(
          `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/${badKey}`,
          { method: "DELETE" }
        );
        expect(delRes.status).toBe(404);
        expect(ApiErrorSchema.parse(delRes.body).error.code).toBe("MODULE_NOT_FOUND");
      }
    });

    it("returns 409 for dependency violations on disable and enable", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.rafiq);

      const disableProducts = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/products`,
        { method: "DELETE" }
      );
      expect(disableProducts.status).toBe(409);
      expect(ApiErrorSchema.parse(disableProducts.body).error.code).toBe("MODULE_HAS_DEPENDENTS");

      for (const key of ["channels", "orders", "inventory", "suppliers", "products"] as const) {
        await api.office.modules.disableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          key
        );
      }

      const enableOrders = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/orders`,
        { method: "PUT" }
      );
      expect(enableOrders.status).toBe(409);
      expect(ApiErrorSchema.parse(enableOrders.body).error.code).toBe("MODULE_DEPENDENCY_MISSING");
    });
  });
});
