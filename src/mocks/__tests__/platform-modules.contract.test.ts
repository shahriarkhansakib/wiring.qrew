import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ACTIVE_OFFICE_MODULE_KEYS,
  ApiErrorSchema,
  PlatformOfficeModulesDtoSchema,
  PlatformTenantModulesDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Platform Tenant & Office Modules MSW contract", () => {
  describe("happy paths", () => {
    it("grants three modules to a new tenant, then grants two to its new office (auto-enabled)", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const tenant = store.createTenant({
        name: "Acme Modules",
        plan: "enterprise",
        ownerName: "Owner",
        ownerEmail: "owner@acme-modules.test",
      });
      const office = store.createOffice(tenant.id, {
        name: "Main Office",
        location: "Dhaka",
      });

      const initialTenant = PlatformTenantModulesDtoSchema.parse(
        await api.platform.modules.getTenantModules(tenant.id)
      );
      expect(initialTenant.granted).toEqual([]);
      expect(initialTenant.allowModuleToggle).toBe(false);

      const updatedTenant = PlatformTenantModulesDtoSchema.parse(
        await api.platform.modules.updateTenantModules(tenant.id, {
          granted: ["products", "inventory", "clients"],
          allowModuleToggle: true,
        })
      );
      expect(updatedTenant.granted).toEqual(["products", "inventory", "clients"]);
      expect(updatedTenant.allowModuleToggle).toBe(true);

      const initialOffice = PlatformOfficeModulesDtoSchema.parse(
        await api.platform.modules.getOfficeModules(tenant.id, office.id)
      );
      expect(initialOffice.tenantGranted).toEqual(["products", "inventory", "clients"]);
      expect(initialOffice.granted).toEqual([]);
      expect(initialOffice.enabled).toEqual([]);

      const updatedOffice = PlatformOfficeModulesDtoSchema.parse(
        await api.platform.modules.updateOfficeModules(tenant.id, office.id, {
          granted: ["products", "inventory"],
        })
      );
      expect(updatedOffice.granted).toEqual(["products", "inventory"]);
      expect(updatedOffice.enabled).toEqual(["products", "inventory"]);
    });
  });

  describe("edge cases", () => {
    it("seeds existing tenants/offices with all active modules and cascades tenant revokes to offices", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const seeded = PlatformTenantModulesDtoSchema.parse(
        await api.platform.modules.getTenantModules(SEED_IDS.tenant.sst)
      );
      expect(seeded.granted).toEqual([...ACTIVE_OFFICE_MODULE_KEYS]);
      expect(seeded.allowModuleToggle).toBe(true);

      const withoutSuppliers = seeded.granted.filter((k) => k !== "suppliers");
      await api.platform.modules.updateTenantModules(SEED_IDS.tenant.sst, {
        granted: withoutSuppliers,
      });

      const officeAfter = PlatformOfficeModulesDtoSchema.parse(
        await api.platform.modules.getOfficeModules(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      );
      expect(officeAfter.tenantGranted).not.toContain("suppliers");
      expect(officeAfter.granted).not.toContain("suppliers");
      expect(officeAfter.enabled).not.toContain("suppliers");
    });
  });

  describe("error cases", () => {
    it("returns 409 MODULE_DEPENDENCY_MISSING and MODULE_HAS_DEPENDENTS on invalid dependency sets", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const tenant = store.createTenant({
        name: "Dep Check Co",
        plan: "enterprise",
        ownerName: "Owner",
        ownerEmail: "owner@dep-check.test",
      });

      const missingRes = await rawRequest(`/platform/tenants/${tenant.id}/modules`, {
        method: "PUT",
        body: { granted: ["orders"] },
      });
      expect(missingRes.status).toBe(409);
      const missingErr = ApiErrorSchema.parse(missingRes.body).error;
      expect(missingErr.code).toBe("MODULE_DEPENDENCY_MISSING");
      expect(missingErr.details?.map((d) => d.message)).toEqual(
        expect.arrayContaining(["products", "inventory", "clients"])
      );

      await api.platform.modules.updateTenantModules(tenant.id, {
        granted: ["products", "inventory"],
      });

      const depRes = await rawRequest(`/platform/tenants/${tenant.id}/modules`, {
        method: "PUT",
        body: { granted: ["inventory"] },
      });
      expect(depRes.status).toBe(409);
      const depErr = ApiErrorSchema.parse(depRes.body).error;
      expect(depErr.code).toBe("MODULE_HAS_DEPENDENTS");
      expect(depErr.details?.map((d) => d.message)).toContain("inventory");

      const rolesMissingRes = await rawRequest(`/platform/tenants/${tenant.id}/modules`, {
        method: "PUT",
        body: { granted: ["roles"] },
      });
      expect(rolesMissingRes.status).toBe(409);
      const rolesMissingErr = ApiErrorSchema.parse(rolesMissingRes.body).error;
      expect(rolesMissingErr.code).toBe("MODULE_DEPENDENCY_MISSING");
      expect(rolesMissingErr.details?.map((d) => d.message)).toContain("office_config");
    });

    it("refuses expenses without wallets and finances without clients", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      const tenant = store.createTenant({
        name: "Phase Zero Co",
        plan: "enterprise",
        ownerName: "Owner",
        ownerEmail: "owner@phase-zero.test",
      });

      for (const [granted, missing] of [
        ["expenses", "wallets"],
        ["finances", "clients"],
      ] as const) {
        const res = await rawRequest(`/platform/tenants/${tenant.id}/modules`, {
          method: "PUT",
          body: { granted: [granted] },
        });
        expect(res.status).toBe(409);
        const error = ApiErrorSchema.parse(res.body).error;
        expect(error.code).toBe("MODULE_DEPENDENCY_MISSING");
        expect(error.details?.map((d) => d.message)).toContain(missing);
      }

      const updated = await api.platform.modules.updateTenantModules(tenant.id, {
        granted: ["wallets", "expenses", "clients", "finances"],
      });
      expect(updated.granted).toEqual(["wallets", "expenses", "clients", "finances"]);
    });

    it("returns 403 FORBIDDEN when a non-platform user calls platform module endpoints", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.nusrat);

      await expect(
        api.platform.modules.getTenantModules(SEED_IDS.tenant.sst)
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);

      await expect(
        api.platform.modules.getOfficeModules(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);
    });
  });
});
