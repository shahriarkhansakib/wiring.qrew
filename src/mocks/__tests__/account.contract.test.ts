import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  AccountTenantItemDtoSchema,
  AccountTenantListResponseSchema,
  ApiErrorSchema,
  AuditLogDtoSchema,
  SessionResponseDtoSchema,
  TenantAuditLogListResponseSchema,
  TenantPortalSummaryDtoSchema,
  TenantWithRoleDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { server } from "../node";
import { rawRequest, setupMockApi, TEST_API_BASE_URL } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("Account Hub & Tenant Portal contracts", () => {
  describe("happy paths", () => {
    it("returns current universal user session from GET /api/v1/me", async () => {
      const { status, body } = await rawRequest("/me");
      expect(status).toBe(200);
      const parsed = SessionResponseDtoSchema.parse(body);
      expect(parsed.authenticated).toBe(true);
      expect(parsed.user.id).toBe(SEED_IDS.user.rafiqAccount);
      expect(parsed.user.email).toBe("rafiqul.islam@meridian.com");
      expect(parsed.user.mfaEnabled).toBe(false);
    });

    it("lists accessible tenants on GET /api/v1/tenants and stays valid against qrew1 TenantWithRoleDto", async () => {
      const { status, body } = await rawRequest("/tenants");
      expect(status).toBe(200);
      const parsed = AccountTenantListResponseSchema.parse(body);
      expect(parsed.map((t) => t.id)).toEqual([SEED_IDS.tenant.meridian]);
      for (const item of body as unknown[]) {
        expect(TenantWithRoleDtoSchema.safeParse(item).success).toBe(true);
      }
      expect(parsed[0]).toMatchObject({
        slug: "meridian-group",
        status: "active",
        roleKey: "tenant_owner",
        membershipStatus: "active",
        plan: "Enterprise",
        officeCount: 0,
        memberCount: 1,
      });
    });

    it("provisions a new tenant via POST /api/v1/tenants and surfaces it in list + audit logs", async () => {
      const { status, body } = await rawRequest("/tenants", {
        method: "POST",
        body: { name: "Northstar Logistics", slug: "northstar-logistics" },
      });
      expect(status).toBe(201);
      const created = AccountTenantItemDtoSchema.parse(body);
      expect(TenantWithRoleDtoSchema.safeParse(body).success).toBe(true);
      expect(created.name).toBe("Northstar Logistics");
      expect(created.slug).toBe("northstar-logistics");
      expect(created.roleKey).toBe("tenant_owner");
      expect(created.plan).toBe("Enterprise");

      const listed = await api.account.listTenants();
      expect(listed.some((t) => t.id === created.id)).toBe(true);

      const logs = await api.account.listTenantAuditLogs(created.id, { limit: 4 });
      expect(logs.length).toBeGreaterThanOrEqual(1);
      expect(logs[0].targetId).toBe(created.id);
      expect(String(logs[0].metadata.description)).toContain("Northstar Logistics");
    });

    it("resolves /t/{tenantSlug} via GET /api/v1/t/{tenantSlug}", async () => {
      const { status, body } = await rawRequest("/t/meridian-group");
      expect(status).toBe(200);
      const summary = TenantPortalSummaryDtoSchema.parse(body);
      expect(summary).toEqual({
        id: SEED_IDS.tenant.meridian,
        name: "Meridian Group",
        slug: "meridian-group",
        status: "active",
      });
    });

    it("returns tenant audit logs matching AuditLogDtoSchema on GET /api/v1/tenants/{tenantId}/audit-logs", async () => {
      const { status, body } = await rawRequest(`/tenants/${SEED_IDS.tenant.sst}/audit-logs?limit=4`);
      expect(status).toBe(200);
      const logs = TenantAuditLogListResponseSchema.parse(body);
      expect(logs).toHaveLength(4);
      for (const item of logs) {
        expect(AuditLogDtoSchema.safeParse(item).success).toBe(true);
        expect(item.tenantId).toBe(SEED_IDS.tenant.sst);
      }
    });
  });

  describe("edge cases", () => {
    it("returns [] on GET /tenants and GET /tenants/{id}/audit-logs when ?mock_empty=1", async () => {
      setMockControls({ empty: true });
      expect(await api.account.listTenants()).toEqual([]);
      expect(await api.account.listTenantAuditLogs(SEED_IDS.tenant.sst, { limit: 4 })).toEqual([]);
    });

    it("returns [] on GET /tenants for a newly registered account with zero organizations", async () => {
      getStore().registerDemoUser({ name: "Samira Khan", email: "samira@northstar.io" });
      expect(await api.account.listTenants()).toEqual([]);
    });

    it("round-trips Bangla organization names and boundary slug lengths (2 and 63 chars)", async () => {
      const minSlug = "ab";
      const createdMin = await api.account.createTenant({
        name: "মেঘনা লজিস্টিক্স",
        slug: minSlug,
      });
      expect(createdMin.name).toBe("মেঘনা লজিস্টিক্স");
      expect(createdMin.slug).toBe(minSlug);
      expect((await api.account.getPortalSummary(minSlug)).slug).toBe(minSlug);

      const maxSlug = "a".repeat(63);
      const createdMax = await api.account.createTenant({
        name: "Max Length Org",
        slug: maxSlug,
      });
      expect(createdMax.slug).toBe(maxSlug);
      expect((await api.account.getPortalSummary(maxSlug)).slug).toBe(maxSlug);
    });

    it("still resolves a suspended tenant on GET /api/v1/t/{tenantSlug} so redirect keeps working", async () => {
      getStore().updateTenant(SEED_IDS.tenant.meridian, { status: "Suspended" });
      const summary = await api.account.getPortalSummary("meridian-group");
      expect(summary.status).toBe("suspended");
    });

    it("filters and limits tenant audit logs by query parameters", async () => {
      const logs = await api.account.listTenantAuditLogs(SEED_IDS.tenant.sst, {
        limit: 2,
        scopeType: "office",
      });
      expect(logs).toHaveLength(2);
      expect(logs.every((l) => l.scopeType === "office")).toBe(true);
    });

    it("honors ?mock_delay before responding", async () => {
      setMockControls({ delayMs: 120 });
      const start = Date.now();
      await api.account.getMe();
      expect(Date.now() - start).toBeGreaterThanOrEqual(100);
    });
  });

  describe("error cases", () => {
    it("returns 400 VALIDATION_ERROR for non-JSON body on POST /api/v1/tenants", async () => {
      const { status, body } = await rawRequest("/tenants", {
        method: "POST",
        rawBody: "{not-json",
      });
      expect(status).toBe(400);
      expect(ApiErrorSchema.parse(body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 422 VALIDATION_ERROR with per-field details for invalid name or slug", async () => {
      const { status, body } = await rawRequest("/tenants", {
        method: "POST",
        body: { name: "A", slug: "Bad Slug!" },
      });
      expect(status).toBe(422);
      const err = ApiErrorSchema.parse(body);
      expect(err.error.code).toBe("VALIDATION_ERROR");
      const fields = err.error.details?.map((d) => d.field);
      expect(fields).toEqual(expect.arrayContaining(["name", "slug"]));
    });

    it("returns 409 TENANT_SLUG_TAKEN when slug already exists (never auto-suffixed)", async () => {
      const { status, body } = await rawRequest("/tenants", {
        method: "POST",
        body: { name: "Meridian Duplicate", slug: "meridian-group" },
      });
      expect(status).toBe(409);
      const err = ApiErrorSchema.parse(body);
      expect(err.error.code).toBe("TENANT_SLUG_TAKEN");
      expect(err.error.details?.[0]?.field).toBe("slug");
    });

    it("returns 422 for invalid slug format and 404 TENANT_NOT_FOUND for unknown slug", async () => {
      const bad = await rawRequest("/t/Invalid_Slug");
      expect(bad.status).toBe(422);
      expect(ApiErrorSchema.parse(bad.body).error.code).toBe("VALIDATION_ERROR");

      const missing = await rawRequest("/t/nonexistent-org");
      expect(missing.status).toBe(404);
      expect(ApiErrorSchema.parse(missing.body).error.code).toBe("TENANT_NOT_FOUND");
    });

    it("returns 422 for non-UUIDv7 tenantId or invalid limit, and 404 for unknown tenant on audit-logs", async () => {
      const badId = await rawRequest("/tenants/not-a-uuid/audit-logs");
      expect(badId.status).toBe(422);
      expect(ApiErrorSchema.parse(badId.body).error.code).toBe("VALIDATION_ERROR");

      const badLimit = await rawRequest(`/tenants/${SEED_IDS.tenant.sst}/audit-logs?limit=0`);
      expect(badLimit.status).toBe(422);
      expect(ApiErrorSchema.parse(badLimit.body).error.code).toBe("VALIDATION_ERROR");

      const missing = await rawRequest(`/tenants/${UNKNOWN_UUID}/audit-logs`);
      expect(missing.status).toBe(404);
      expect(ApiErrorSchema.parse(missing.body).error.code).toBe("TENANT_NOT_FOUND");
    });

    it.each([401, 403, 500])(
      "surfaces injected %i error envelope as ApiError",
      async (status) => {
        setMockControls({ errorStatus: status });
        const err = await api.account.listTenants().catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ApiError);
        expect((err as ApiError).status).toBe(status);
      },
    );

    it("rejects with INVALID_RESPONSE when response breaks contract", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/me`, () =>
          HttpResponse.json({ authenticated: true, user: { id: "bad-id" } }),
        ),
      );
      const err = await api.account.getMe().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe("INVALID_RESPONSE");
    });
  });
});
