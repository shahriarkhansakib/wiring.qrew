import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ACTIVE_OFFICE_MODULE_KEYS,
  ApiErrorSchema,
  OfficeModulesDtoSchema,
  type OfficeModuleKey,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const TENANT = SEED_IDS.tenant.sst;
const OFFICE = SEED_IDS.office.chittagong;
const BASE = `/tenants/${TENANT}/offices/${OFFICE}`;

/** Switches modules off as the platform console would (dependents listed by the caller). */
async function disableModules(...off: OfficeModuleKey[]) {
  const store = getStore();
  const user = store.getCurrentUser().id;
  store.setCurrentUser(SEED_IDS.user.sakib);
  await api.platform.modules.updateOfficeModules(TENANT, OFFICE, {
    granted: [...ACTIVE_OFFICE_MODULE_KEYS],
    enabled: ACTIVE_OFFICE_MODULE_KEYS.filter((key) => !off.includes(key)),
  });
  store.setCurrentUser(user);
}

describe("Office Modules MSW contract", () => {
  describe("happy paths", () => {
    it("lists every active module with its granted and enabled state", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      const list = OfficeModulesDtoSchema.parse(await api.office.modules.listOfficeModules(TENANT, OFFICE));
      expect(list.modules.map((m) => m.moduleKey)).toEqual([...ACTIVE_OFFICE_MODULE_KEYS]);
      expect(list.modules.every((m) => m.granted && m.enabled)).toBe(true);
    });

    it("leaves a granted but disabled module out of entitlements and permissions", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      await disableModules("invoice_templates");

      const snapshot = await api.account.getAccessSnapshot();
      const entitlement = snapshot.entitlements.find((e) => e.officeId === OFFICE);
      const grant = snapshot.grants.find((g) => g.scope.type === "office" && g.scope.officeId === OFFICE);
      expect(entitlement?.modules).not.toContain("invoice_templates");
      expect(grant?.permissions.some((p) => p.startsWith("office.invoice_template."))).toBe(false);
      expect(grant?.permissions).toContain("office.invoice.general.create");
    });
  });

  describe("edge cases", () => {
    it("keeps the template list open to invoice staff while the builder is off", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      await disableModules("invoice_templates");
      expect((await rawRequest(`${BASE}/invoice-templates`)).status).toBe(200);
    });

    it("has no route to switch a module from the client side", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      const res = await rawRequest(`${BASE}/modules/suppliers`, { method: "PUT" });
      expect(res.status).toBe(404);
    });
  });

  describe("error cases", () => {
    it("refuses a disabled module's routes with 403 MODULE_DISABLED", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      await disableModules("invoice_templates");

      const res = await rawRequest(`${BASE}/invoice-templates`, {
        method: "POST",
        body: { name: "Blocked", code: "BLK" },
      });
      expect(res.status).toBe(403);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("MODULE_DISABLED");
    });

    it.each([
      ["finances", "finances/summary"],
      ["ops_files", "modules/ops_files/workflow"],
      ["products", "field-definitions?entity=product"],
    ] as const)("refuses %s routes while it is off", async (moduleKey, path) => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      // Dependents go off with it.
      await disableModules(moduleKey, "inventory", "orders", "channels", "suppliers");
      const res = await rawRequest(`${BASE}/${path}`);
      expect(res.status).toBe(403);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("MODULE_DISABLED");
    });

    it("leaves the fields of a disabled module out of the full list", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      await disableModules("ops_files");
      const res = await rawRequest(`${BASE}/field-definitions`);
      expect(res.status).toBe(200);
      expect((res.body as { entity: string }[]).map((d) => d.entity)).not.toContain("file");
    });

    it("refuses role writes without the roles module but keeps the role list readable", async () => {
      getStore().setCurrentUser(SEED_IDS.user.rafiq);
      await disableModules("roles");

      expect((await rawRequest(`${BASE}/roles`)).status).toBe(200);
      const write = await rawRequest(`${BASE}/roles`, {
        method: "POST",
        body: { name: "Packer", key: "packer" },
      });
      expect(write.status).toBe(403);
    });

    it("refuses the module list without office.module.read", async () => {
      getStore().setCurrentUser(SEED_IDS.user.nusrat);
      try {
        await api.office.modules.listOfficeModules(TENANT, OFFICE);
        expect.unreachable("should have been refused");
      } catch (error) {
        expect(isApiError(error) && error.status).toBe(403);
      }
    });
  });
});
