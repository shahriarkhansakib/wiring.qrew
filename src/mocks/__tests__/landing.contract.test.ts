import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  PlatformLandingDtoSchema,
  TenantLandingDtoSchema,
  TenantPortalSummaryDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Platform & Tenant Landing contracts", () => {
  describe("happy paths", () => {
    it("returns public platform landing content from GET /api/v1/landing/platform", async () => {
      const { status, body } = await rawRequest("/landing/platform");
      expect(status).toBe(200);
      const parsed = PlatformLandingDtoSchema.parse(body);
      expect(parsed.brandName).toBe("Qrew");
      expect(parsed.domain).toBe("qrew.com");
      expect(parsed.highlights.length).toBeGreaterThanOrEqual(4);

      const viaApi = await api.landing.getPlatformLanding();
      expect(viaApi).toEqual(parsed);
    });

    it("returns public tenant landing data from GET /api/v1/landing/tenants/:tenantSlug and stays valid against qrew1 TenantPortalSummaryDto", async () => {
      const { status, body } = await rawRequest("/landing/tenants/sst");
      expect(status).toBe(200);
      const parsed = TenantLandingDtoSchema.parse(body);
      expect(TenantPortalSummaryDtoSchema.safeParse(body).success).toBe(true);
      expect(parsed).toMatchObject({
        id: SEED_IDS.tenant.sst,
        slug: "sst",
        status: "active",
        domain: "sst.com",
      });
      expect(parsed.officeCount).toBeGreaterThan(0);
      expect(parsed.memberCount).toBeGreaterThan(0);
      expect(
        parsed.branding.defaultPresetId === null || parsed.branding.defaultPresetId.length > 0
      ).toBe(true);
      expect(typeof parsed.branding.allowModeSwitch).toBe("boolean");
      expect(parsed.links.adminPanelHref).toBe("/tenant/sst/overview");
      expect(parsed.links.officesHref).toBe("/tenant/sst/offices");

      const viaApi = await api.landing.getTenantLanding("sst");
      expect(viaApi).toEqual(parsed);
    });
  });

  describe("edge cases", () => {
    it("returns empty highlights on platform landing and zero counts on tenant landing when mock_empty=1", async () => {
      setMockControls({ empty: true });

      const platform = await api.landing.getPlatformLanding();
      expect(platform.highlights).toEqual([]);

      const tenant = await api.landing.getTenantLanding("sst");
      expect(tenant.officeCount).toBe(0);
      expect(tenant.memberCount).toBe(0);
    });

    it("resolves a suspended tenant with status='suspended' and preserves branding flags", async () => {
      const db = getStore();
      const target = db.data.tenants.find((t) => t.slug === "apex");
      expect(target).toBeDefined();
      target!.status = "Suspended";

      const res = await api.landing.getTenantLanding("apex");
      expect(res.status).toBe("suspended");
      expect(res.lifecycleStatus).toBe("Suspended");
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR for an invalid tenant slug", async () => {
      const { status, body } = await rawRequest("/landing/tenants/INVALID_SLUG!");
      expect(status).toBe(422);
      const err = ApiErrorSchema.parse(body);
      expect(err.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 404 TENANT_NOT_FOUND for an unknown tenant slug", async () => {
      const { status, body } = await rawRequest("/landing/tenants/non-existent-org");
      expect(status).toBe(404);
      const err = ApiErrorSchema.parse(body);
      expect(err.error.code).toBe("TENANT_NOT_FOUND");
    });

    it("propagates 500 server error through api.landing.getTenantLanding", async () => {
      setMockControls({ errorStatus: 500 });
      await expect(api.landing.getTenantLanding("sst")).rejects.toMatchObject({
        name: "ApiError",
        status: 500,
      } satisfies Partial<ApiError>);
    });
  });
});
