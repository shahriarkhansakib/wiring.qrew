import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  PLATFORM_DOMAIN_ERROR_CODES as CODES,
  PlatformEmailSenderDtoSchema,
  PlatformTenantDomainDtoSchema,
  PlatformTenantDomainsResponseSchema,
  TenantBrandDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

setupMockApi();

const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("Platform tenant domains, email sender & brand contracts", () => {
  describe("happy paths", () => {
    it("lists domains, email sender, brand, and invite readiness for a tenant", async () => {
      const { status, body } = await rawRequest(
        `/platform/tenants/${SEED_IDS.tenant.sst}/domains`
      );
      expect(status).toBe(200);
      const parsed = PlatformTenantDomainsResponseSchema.parse(body);
      expect(parsed.domains[0]).toMatchObject({
        hostname: "app.sst.com",
        status: "active",
        isPrimary: true,
      });
      expect(parsed.inviteReadiness).toEqual({
        hasActiveDomain: true,
        emailVerified: true,
        ready: true,
      });
    });

    it("adds a domain, checks it to turn active, sets primary, and removes it", async () => {
      const added = await api.platform.domains.addPlatformTenantDomain(SEED_IDS.tenant.apex, {
        hostname: "app.portal.example.com",
      });
      expect(PlatformTenantDomainDtoSchema.parse(added).status).toBe("pending");
      expect(added.records.length).toBeGreaterThanOrEqual(2);

      const checked = await api.platform.domains.checkPlatformTenantDomain(
        SEED_IDS.tenant.apex,
        added.id
      );
      expect(checked.status).toBe("active");
      expect(checked.isPrimary).toBe(true);

      const primary = await api.platform.domains.setPrimaryPlatformTenantDomain(
        SEED_IDS.tenant.apex,
        added.id
      );
      expect(primary.isPrimary).toBe(true);

      const removed = await api.platform.domains.removePlatformTenantDomain(
        SEED_IDS.tenant.apex,
        added.id
      );
      expect(removed.status).toBe("removed");
      expect(removed.isPrimary).toBe(false);
    });

    it("configures and verifies email sender and updates tenant brand", async () => {
      const sender = await api.platform.domains.configurePlatformEmailSender(
        SEED_IDS.tenant.meridian,
        { domain: "meridian.example.com" }
      );
      expect(PlatformEmailSenderDtoSchema.parse(sender)).toMatchObject({
        domain: "meridian.example.com",
        fromAddress: "no-reply@meridian.example.com",
        status: "pending",
      });

      const verified = await api.platform.domains.checkPlatformEmailSender(
        SEED_IDS.tenant.meridian
      );
      expect(verified.status).toBe("verified");

      const updatedBrand = await api.platform.domains.updatePlatformTenantBrand(
        SEED_IDS.tenant.meridian,
        {
          displayName: "Meridian Portal",
          logoUrl: "https://cdn.meridian.example/logo.png",
          iconUrl: "https://cdn.meridian.example/icon.png",
        }
      );
      expect(TenantBrandDtoSchema.parse(updatedBrand)).toEqual({
        displayName: "Meridian Portal",
        logoUrl: "https://cdn.meridian.example/logo.png",
        iconUrl: "https://cdn.meridian.example/icon.png",
      });
    });
  });

  describe("edge cases", () => {
    it("surfaces a failing recheck on an active domain without deactivating or hiding it", async () => {
      const added = await api.platform.domains.addPlatformTenantDomain(SEED_IDS.tenant.sst, {
        hostname: "failing.sst.example.com",
      });
      const activated = await api.platform.domains.checkPlatformTenantDomain(
        SEED_IDS.tenant.sst,
        added.id
      );
      expect(activated.status).toBe("active");

      const rechecked = await api.platform.domains.checkPlatformTenantDomain(
        SEED_IDS.tenant.sst,
        added.id
      );
      expect(rechecked.status).toBe("active");
      expect(rechecked.lastRecheckFailed).toBe(true);
      expect(rechecked.lastRecheckError).toContain("cname.vercel-dns.com");
      expect(rechecked.records.find((r) => r.category === "dns")?.status).toBe("failing");
    });

    it("returns empty domains and not-ready invite status when mock_empty=1", async () => {
      setMockControls({ empty: true });
      const data = await api.platform.domains.getPlatformTenantDomains(SEED_IDS.tenant.sst);
      expect(data.domains).toEqual([]);
      expect(data.emailSender.status).toBe("unconfigured");
      expect(data.inviteReadiness.ready).toBe(false);
    });
  });

  describe("error cases", () => {
    it("rejects a duplicate hostname with 409 DOMAIN_HOSTNAME_TAKEN", async () => {
      const { status, body } = await rawRequest(
        `/platform/tenants/${SEED_IDS.tenant.apex}/domains`,
        {
          method: "POST",
          body: { hostname: "app.sst.com" },
        }
      );
      expect(status).toBe(409);
      const err = ApiErrorSchema.parse(body);
      expect(err.error.code).toBe(CODES.hostnameTaken);
    });

    it("rejects setting a pending domain as primary with 409 DOMAIN_NOT_ACTIVE", async () => {
      const list = await api.platform.domains.getPlatformTenantDomains(SEED_IDS.tenant.apex);
      const pending = list.domains.find((d) => d.status === "pending");
      expect(pending).toBeDefined();

      const { status, body } = await rawRequest(
        `/platform/tenants/${SEED_IDS.tenant.apex}/domains/${pending!.id}/primary`,
        { method: "POST" }
      );
      expect(status).toBe(409);
      expect(ApiErrorSchema.parse(body).error.code).toBe(CODES.domainNotActive);
    });

    it("rejects invalid hostname and non-HTTPS brand URL with 422 VALIDATION_ERROR", async () => {
      const badHost = await rawRequest(`/platform/tenants/${SEED_IDS.tenant.apex}/domains`, {
        method: "POST",
        body: { hostname: "https://bad host/" },
      });
      expect(badHost.status).toBe(422);
      expect(ApiErrorSchema.parse(badHost.body).error.code).toBe(CODES.validationError);

      const badLogo = await rawRequest(`/platform/tenants/${SEED_IDS.tenant.apex}/brand`, {
        method: "PATCH",
        body: { logoUrl: "http://insecure.example/logo.png" },
      });
      expect(badLogo.status).toBe(422);
      expect(ApiErrorSchema.parse(badLogo.body).error.code).toBe(CODES.validationError);
    });

    it("returns 404 for unknown tenant or domain IDs", async () => {
      const unknownTenant = await rawRequest(`/platform/tenants/${UNKNOWN_UUID}/domains`);
      expect(unknownTenant.status).toBe(404);
      expect(ApiErrorSchema.parse(unknownTenant.body).error.code).toBe(CODES.tenantNotFound);

      const unknownDomain = await rawRequest(
        `/platform/tenants/${SEED_IDS.tenant.sst}/domains/${UNKNOWN_UUID}/check`,
        { method: "POST" }
      );
      expect(unknownDomain.status).toBe(404);
      expect(ApiErrorSchema.parse(unknownDomain.body).error.code).toBe(CODES.domainNotFound);
    });
  });
});
