import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import { ApiErrorSchema, OfficeModuleDtoSchema } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Office Modules MSW contract", () => {
  describe("happy paths", () => {
    it("lists enabled modules, disables commerce (204), and re-enables commerce (200)", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.rafiq);

      const initial = OfficeModuleDtoSchema.array().parse(
        await api.office.modules.listOfficeModules(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      );
      expect(initial.map((m) => m.moduleKey)).toEqual(["commerce"]);

      const deleted = await api.office.modules.disableOfficeModule(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "commerce"
      );
      expect(deleted).toBeUndefined();

      const afterDisable = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(afterDisable).toEqual([]);

      const snapDisabled = await api.account.getAccessSnapshot();
      const chittagongDisabled = snapDisabled.entitlements.find(
        (e) => e.officeId === SEED_IDS.office.chittagong
      );
      expect(chittagongDisabled?.modules).toEqual([]);

      const enabled = OfficeModuleDtoSchema.parse(
        await api.office.modules.enableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "commerce"
        )
      );
      expect(enabled.moduleKey).toBe("commerce");
      expect(enabled.enabledBy).not.toBeNull();

      const snapEnabled = await api.account.getAccessSnapshot();
      const chittagongEnabled = snapEnabled.entitlements.find(
        (e) => e.officeId === SEED_IDS.office.chittagong
      );
      expect(chittagongEnabled?.modules).toEqual(["commerce"]);
    });
  });

  describe("edge cases", () => {
    it("treats enabling an already-enabled module as idempotent", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const first = OfficeModuleDtoSchema.parse(
        await api.office.modules.enableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "commerce"
        )
      );
      expect(first.moduleKey).toBe("commerce");

      const list = await api.office.modules.listOfficeModules(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(list).toHaveLength(1);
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
          "commerce"
        )
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);

      await expect(
        api.office.modules.disableOfficeModule(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "commerce"
        )
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 403);
    });

    it("returns 404 MODULE_NOT_FOUND for an unknown moduleKey", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.rafiq);

      const putRes = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/unknown_module`,
        { method: "PUT" }
      );
      expect(putRes.status).toBe(404);
      expect(ApiErrorSchema.parse(putRes.body).error.code).toBe("MODULE_NOT_FOUND");

      const delRes = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/unknown_module`,
        { method: "DELETE" }
      );
      expect(delRes.status).toBe(404);
      expect(ApiErrorSchema.parse(delRes.body).error.code).toBe("MODULE_NOT_FOUND");
    });
  });
});
