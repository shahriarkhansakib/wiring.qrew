import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  TENANT_SETTINGS_ERROR_CODES,
  TenantSettingsDtoSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantId(): string {
  const tenant = getStore().getTenants()[0];
  if (!tenant) throw new Error("Expected at least one seeded tenant");
  return tenant.id;
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Tenant Settings MSW contract", () => {
  describe("happy paths", () => {
    it("reads tenant settings with plan summary in minor units", async () => {
      const tenantId = firstTenantId();
      const settings = TenantSettingsDtoSchema.parse(await api.tenant.settings.get(tenantId));

      expect(settings.id).toBe(tenantId);
      expect(settings.plan.monthlyPriceMinor).toBeGreaterThanOrEqual(0);
      expect(settings.plan.annualPriceMinor).toBeGreaterThanOrEqual(0);
      expect(settings.plan.entitlements.length).toBeGreaterThan(0);
    });

    it("updates company name and custom domain", async () => {
      const tenantId = firstTenantId();
      const updated = TenantSettingsDtoSchema.parse(
        await api.tenant.settings.update(tenantId, {
          name: "SST Logistics Ltd",
          domain: "portal.sst-logistics.com",
        })
      );

      expect(updated.name).toBe("SST Logistics Ltd");
      expect(updated.domain).toBe("portal.sst-logistics.com");
    });
  });

  describe("edge cases", () => {
    it("allows updating only name without changing domain", async () => {
      const tenantId = firstTenantId();
      const before = await api.tenant.settings.get(tenantId);
      const updated = TenantSettingsDtoSchema.parse(
        await api.tenant.settings.update(tenantId, { name: "Renamed Org" })
      );

      expect(updated.name).toBe("Renamed Org");
      expect(updated.domain).toBe(before.domain);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR on invalid domain or empty body", async () => {
      const tenantId = firstTenantId();
      const badDomainRes = await rawRequest(`/tenants/${tenantId}/settings`, {
        method: "PATCH",
        body: { domain: "not a domain" },
      });
      expect(badDomainRes.status).toBe(422);
      const errBody = ApiErrorSchema.parse(badDomainRes.body);
      expect(errBody.error.code).toBe(TENANT_SETTINGS_ERROR_CODES.validationError);
      expect(errBody.error.details?.[0]?.field).toBe("domain");

      const emptyRes = await rawRequest(`/tenants/${tenantId}/settings`, {
        method: "PATCH",
        body: {},
      });
      expect(emptyRes.status).toBe(422);
      ApiErrorSchema.parse(emptyRes.body);
    });

    it("returns 409 TENANT_DOMAIN_TAKEN when updating domain to one used by another tenant", async () => {
      const store = getStore();
      const tenants = store.getTenants();
      if (tenants.length < 2) throw new Error("Expected at least two seeded tenants");
      const [first, second] = tenants;
      const secondSettings = await api.tenant.settings.get(second!.id);

      await expect(
        api.tenant.settings.update(first!.id, { domain: secondSettings.domain })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_SETTINGS_ERROR_CODES.domainTaken
      );
    });

    it("returns 404 TENANT_NOT_FOUND for unknown tenant id", async () => {
      await expect(api.tenant.settings.get(UNKNOWN_UUID_V7)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_SETTINGS_ERROR_CODES.tenantNotFound
      );
    });
  });
});
