import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ACTIVE_OFFICE_MODULE_KEYS,
  ApiErrorSchema,
  OfficeConfigSettingsDtoSchema,
  OfficeModuleDtoSchema,
  OfficeModulesDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Office Modules MSW contract", () => {
  describe("happy paths", () => {
    it("lists all 15 active modules, disables a leaf module (204), and re-enables it (200)", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.rafiq);

      const initial = OfficeModulesDtoSchema.parse(
        await api.office.modules.listOfficeModules(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      );
      expect(initial.allowModuleToggle).toBe(true);
      expect(initial.officeAdminRoleManagement).toBe(false);
      expect(initial.modules.map((m) => m.moduleKey)).toEqual([...ACTIVE_OFFICE_MODULE_KEYS]);
      expect(initial.modules.every((m) => m.granted && m.enabled)).toBe(true);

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
      // Switched off, but still part of the plan: granted stays true.
      expect(afterDisable.modules.find((m) => m.moduleKey === "suppliers")).toMatchObject({
        granted: true,
        enabled: false,
        enabledAt: null,
        enabledBy: null,
      });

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

    it("reads and updates officeAdminRoleManagement via config/settings and reflects it on GET modules", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.rafiq);

      const initial = OfficeConfigSettingsDtoSchema.parse(
        await api.office.modules.getConfigSettings(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      );
      expect(initial.officeAdminRoleManagement).toBe(false);

      const updated = OfficeConfigSettingsDtoSchema.parse(
        await api.office.modules.updateConfigSettings(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          { officeAdminRoleManagement: true }
        )
      );
      expect(updated.officeAdminRoleManagement).toBe(true);

      const modules = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(modules.officeAdminRoleManagement).toBe(true);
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
      expect(list.modules).toHaveLength(ACTIVE_OFFICE_MODULE_KEYS.length);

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
      expect(afterChain.modules.find((m) => m.moduleKey === "products")?.enabled).toBe(false);
    });

    it("lists a new office with nothing granted and every module off, like production", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      const office = store.createOffice(SEED_IDS.tenant.sst, { name: "Fresh Store", location: "Dhaka" });

      const view = OfficeModulesDtoSchema.parse(
        await api.office.modules.listOfficeModules(SEED_IDS.tenant.sst, office.id)
      );
      expect(view.modules).toHaveLength(ACTIVE_OFFICE_MODULE_KEYS.length);
      expect(view.modules.some((m) => m.granted || m.enabled)).toBe(false);
    });

    it("reports allowModuleToggle=false for a tenant the platform has not opened up", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      const tenant = store.createTenant({
        name: "Locked Co",
        plan: "enterprise",
        ownerName: "Owner",
        ownerEmail: "owner@locked-co.test",
      });
      const office = store.createOffice(tenant.id, { name: "Main", location: "Dhaka" });

      const view = OfficeModulesDtoSchema.parse(
        await api.office.modules.listOfficeModules(tenant.id, office.id)
      );
      expect(view.allowModuleToggle).toBe(false);
      expect(view.modules.every((m) => !m.granted)).toBe(true);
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

    it("returns 403 MODULE_TOGGLE_DISABLED when the tenant may not toggle modules", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      await api.platform.modules.updateTenantModules(SEED_IDS.tenant.sst, {
        allowModuleToggle: false,
      });
      const base = `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/suppliers`;

      for (const method of ["PUT", "DELETE"] as const) {
        const res = await rawRequest(base, { method });
        expect(res.status).toBe(403);
        expect(ApiErrorSchema.parse(res.body).error.code).toBe("MODULE_TOGGLE_DISABLED");
      }
      const view = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(view.allowModuleToggle).toBe(false);
      expect(view.modules.find((m) => m.moduleKey === "suppliers")?.enabled).toBe(true);
    });

    it("returns 403 MODULE_NOT_GRANTED when enabling a module the office was not granted", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      const granted = ACTIVE_OFFICE_MODULE_KEYS.filter((k) => k !== "workspace_tasks");
      await api.platform.modules.updateOfficeModules(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong, {
        granted,
      });

      const res = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/workspace_tasks`,
        { method: "PUT" }
      );
      expect(res.status).toBe(403);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("MODULE_NOT_GRANTED");

      const view = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(view.modules.find((m) => m.moduleKey === "workspace_tasks")).toMatchObject({
        granted: false,
        enabled: false,
      });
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

      const disableOfficeConfig = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/office_config`,
        { method: "DELETE" }
      );
      expect(disableOfficeConfig.status).toBe(409);
      expect(ApiErrorSchema.parse(disableOfficeConfig.body).error.code).toBe("MODULE_HAS_DEPENDENTS");
    });

    it("returns 403 FORBIDDEN on config/settings when lacking office.settings.update", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.nusrat);

      await expect(
        api.office.modules.getConfigSettings(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);

      await expect(
        api.office.modules.updateConfigSettings(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          { officeAdminRoleManagement: true }
        )
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);
    });
  });
});
