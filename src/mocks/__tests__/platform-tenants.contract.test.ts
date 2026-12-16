import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  PaginatedPlatformTenantOfficesResponseSchema,
  PaginatedPlatformTenantsResponseSchema,
  PlatformTenantListItemDtoSchema,
  PlatformTenantSummaryDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { server } from "../node";
import { rawRequest, setupMockApi, TEST_API_BASE_URL } from "./helpers";

const getStore = setupMockApi();

const SST_UUID = SEED_IDS.tenant.sst;
const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("GET /api/v1/platform/tenants", () => {
  describe("happy paths", () => {
    it("returns a paginated { items, meta } response that parses with the contract", async () => {
      const { status, body } = await rawRequest("/platform/tenants");
      expect(status).toBe(200);
      const parsed = PaginatedPlatformTenantsResponseSchema.parse(body);
      const total = getStore().getTenants().length;
      expect(parsed.items).toHaveLength(total);
      expect(parsed.meta).toEqual({
        page: 1,
        pageSize: 25,
        totalItems: total,
        totalPages: total === 0 ? 0 : 1,
      });
    });

    it("supports explicit page and pageSize query parameters", async () => {
      const all = await api.platform.tenants.list();
      expect(all.items.length).toBeGreaterThanOrEqual(2);
      const pageOne = await api.platform.tenants.list({ page: 1, pageSize: 1 });
      const pageTwo = await api.platform.tenants.list({ page: 2, pageSize: 1 });
      expect(pageOne.items).toHaveLength(1);
      expect(pageTwo.items).toHaveLength(1);
      expect(pageOne.items[0].id).toBe(all.items[0].id);
      expect(pageTwo.items[0].id).toBe(all.items[1].id);
      expect(pageTwo.meta).toEqual({
        page: 2,
        pageSize: 1,
        totalItems: all.items.length,
        totalPages: all.items.length,
      });
    });

    it("keeps every item valid against qrew1's unedited PlatformTenantSummaryDto", async () => {
      const { body } = await rawRequest("/platform/tenants");
      const parsed = PaginatedPlatformTenantsResponseSchema.parse(body);
      for (const item of parsed.items) {
        expect(PlatformTenantSummaryDtoSchema.safeParse(item).success).toBe(true);
      }
    });

    it("maps a seed tenant field for field", async () => {
      const { items: tenants } = await api.platform.tenants.list();
      const sst = tenants.find((t) => t.id === SST_UUID);
      const source = getStore().getTenants().find((t) => t.id === SEED_IDS.tenant.sst);
      expect(source).toBeDefined();
      expect(sst).toEqual({
        id: SST_UUID,
        name: source?.name,
        slug: "sst",
        status: "active",
        memberCount: source?.memberCount,
        officeCount: source?.officeCount,
        createdAt: `${source?.createdAt}T00:00:00.000Z`,
        ownerName: source?.ownerName,
        planKey: "Enterprise",
        lifecycleStatus: "active",
      });
    });

    it("keeps the qrew1 list item a strict superset of PlatformTenantSummaryDto without ownerEmail", () => {
      const summaryKeys = Object.keys(PlatformTenantSummaryDtoSchema.shape);
      const itemKeys = Object.keys(PlatformTenantListItemDtoSchema.shape);
      expect(itemKeys).toEqual(expect.arrayContaining(summaryKeys));
      expect(itemKeys.filter((k) => !summaryKeys.includes(k)).sort()).toEqual([
        "lifecycleStatus",
        "ownerName",
        "planKey",
      ]);
    });

    it("reports a suspended tenant as status suspended", async () => {
      getStore().updateTenant(SEED_IDS.tenant.apex, { status: "Suspended" });
      const { items: tenants } = await api.platform.tenants.list();
      const apex = tenants.find((t) => t.id === SEED_IDS.tenant.apex);
      expect(apex?.status).toBe("suspended");
      expect(apex?.lifecycleStatus).toBe("suspended");
    });
  });

  describe("edge cases", () => {
    it("returns empty items and zero totals when there are no tenants", async () => {
      getStore().data.tenants = [];
      const { status, body } = await rawRequest("/platform/tenants");
      expect(status).toBe(200);
      expect(PaginatedPlatformTenantsResponseSchema.parse(body)).toEqual({
        items: [],
        meta: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0 },
      });
    });

    it("returns empty items with ?mock_empty=1", async () => {
      setMockControls({ empty: true });
      const res = await api.platform.tenants.list();
      expect(res.items).toEqual([]);
      expect(res.meta.totalItems).toBe(0);
    });

    it("returns empty items for an out-of-range page while keeping totalItems", async () => {
      const total = getStore().getTenants().length;
      const res = await api.platform.tenants.list({ page: 99, pageSize: 10 });
      expect(res.items).toEqual([]);
      expect(res.meta).toEqual({
        page: 99,
        pageSize: 10,
        totalItems: total,
        totalPages: Math.ceil(total / 10),
      });
    });

    it("keeps qrew1 status active for trial, expired, pending and cancelled tenants", async () => {
      const statuses = ["Trial", "Expired", "Pending", "Cancelled"];
      const ids = getStore().getTenants().slice(0, statuses.length).map((t) => t.id);
      ids.forEach((id, i) => getStore().updateTenant(id, { status: statuses[i] }));
      const { items: tenants } = await api.platform.tenants.list();
      ids.forEach((id, i) => {
        const item = tenants.find((t) => t.id === id);
        expect(item?.status).toBe("active");
        expect(item?.lifecycleStatus).toBe(statuses[i].toLowerCase());
      });
    });

    it("round-trips a long Bangla tenant name, which gets the fallback slug", async () => {
      const name = `মেঘনা লজিস্টিক্স ${"অ".repeat(200)}`;
      const created = getStore().createTenant({ name, ownerName: "Mina", ownerEmail: "m@example.com" });
      const { items: tenants } = await api.platform.tenants.list();
      const item = tenants.find((t) => t.id === created.id);
      expect(item?.name).toBe(name);
      expect(item?.slug).toBe("tenant");
    });

    it("waits for an injected delay before answering", async () => {
      setMockControls({ delayMs: 120 });
      const started = Date.now();
      await api.platform.tenants.list();
      expect(Date.now() - started).toBeGreaterThanOrEqual(100);
    });
  });

  describe("error cases", () => {
    it.each([400, 403, 404, 409, 500])(
      "answers an injected %i with the qrew1 error envelope",
      async (status) => {
        setMockControls({ errorStatus: status });
        const response = await rawRequest("/platform/tenants");
        expect(response.status).toBe(status);
        expect(ApiErrorSchema.safeParse(response.body).success).toBe(true);
      }
    );

    it("surfaces an injected 403 as ApiError FORBIDDEN", async () => {
      setMockControls({ errorStatus: 403 });
      const error = await api.platform.tenants.list().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 403, code: "FORBIDDEN", isForbidden: true });
    });

    it("surfaces an injected 500 as ApiError INTERNAL_ERROR with a requestId", async () => {
      setMockControls({ errorStatus: 500 });
      const error = (await api.platform.tenants.list().catch((e: unknown) => e)) as ApiError;
      expect(error).toMatchObject({ status: 500, code: "INTERNAL_ERROR" });
      expect(error.requestId).toMatch(/^req_/);
    });

    it("answers 422 VALIDATION_ERROR for invalid pagination parameters", async () => {
      const { status, body } = await rawRequest("/platform/tenants?page=0&pageSize=101");
      expect(status).toBe(422);
      const envelope = ApiErrorSchema.parse(body);
      expect(envelope.error.code).toBe("VALIDATION_ERROR");
      expect(envelope.error.details?.map((d) => d.field)).toEqual(
        expect.arrayContaining(["page", "pageSize"])
      );
    });

    it("turns a bare-array or malformed response into ApiError INVALID_RESPONSE instead of crashing", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants`, () =>
          HttpResponse.json([{ id: "ten_sst", name: 42 }])
        )
      );
      const bareError = (await api.platform.tenants.list().catch((e: unknown) => e)) as ApiError;
      expect(bareError).toBeInstanceOf(ApiError);
      expect(bareError.code).toBe("INVALID_RESPONSE");

      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants`, () =>
          HttpResponse.json({
            items: [{ id: "ten_sst", name: 42 }],
            meta: { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 },
          })
        )
      );
      const itemError = (await api.platform.tenants.list().catch((e: unknown) => e)) as ApiError;
      expect(itemError).toBeInstanceOf(ApiError);
      expect(itemError.code).toBe("INVALID_RESPONSE");
      expect(itemError.details.map((d) => d.field)).toEqual(
        expect.arrayContaining(["items.0.id", "items.0.name"])
      );
    });
  });
});

describe("GET /api/v1/platform/tenants/{tenantId}/offices", () => {
  describe("happy paths", () => {
    it("returns the tenant's paginated offices, parsing with the contract", async () => {
      const { status, body } = await rawRequest(`/platform/tenants/${SST_UUID}/offices`);
      expect(status).toBe(200);
      const parsed = PaginatedPlatformTenantOfficesResponseSchema.parse(body);
      const source = getStore().getOfficesByTenant(SEED_IDS.tenant.sst);
      expect(parsed.items.map((o) => o.name)).toEqual(source.map((o) => o.name));
      expect(parsed.items.every((o) => o.tenantId === SST_UUID)).toBe(true);
      expect(parsed.meta.totalItems).toBe(source.length);
    });

    it("carries location and staff count for each office", async () => {
      const { items: offices } = await api.platform.tenants.listOffices(SST_UUID);
      const source = getStore().getOfficesByTenant(SEED_IDS.tenant.sst)[0];
      expect(offices[0]).toMatchObject({
        id: source.id,
        location: source.location,
        staffCount: source.staffCount,
        status: "active",
      });
    });

    it("paginates offices when page and pageSize are given", async () => {
      const all = await api.platform.tenants.listOffices(SST_UUID);
      expect(all.items.length).toBeGreaterThanOrEqual(2);
      const pageOne = await api.platform.tenants.listOffices(SST_UUID, { page: 1, pageSize: 1 });
      const pageTwo = await api.platform.tenants.listOffices(SST_UUID, { page: 2, pageSize: 1 });
      expect(pageOne.items).toHaveLength(1);
      expect(pageTwo.items).toHaveLength(1);
      expect(pageOne.items[0].id).not.toBe(pageTwo.items[0].id);
      expect(pageTwo.meta).toEqual({
        page: 2,
        pageSize: 1,
        totalItems: all.items.length,
        totalPages: all.items.length,
      });
    });
  });

  describe("edge cases", () => {
    it("returns empty items for a tenant without offices", async () => {
      getStore().data.offices = getStore().data.offices.filter((o) => o.tenantId !== SEED_IDS.tenant.sst);
      const res = await api.platform.tenants.listOffices(SST_UUID);
      expect(res.items).toEqual([]);
      expect(res.meta).toMatchObject({ totalItems: 0, totalPages: 0 });
    });

    it.each([
      ["Archived", "archived", "archived"],
      ["Suspended", "active", "suspended"],
      ["Something else", "active", "active"],
    ])(
      "maps a store office status of %s to status %s and lifecycleStatus %s",
      async (storeStatus, status, lifecycleStatus) => {
        const first = getStore().data.offices.find((o) => o.tenantId === SEED_IDS.tenant.sst);
        if (first) first.status = storeStatus;
        const { items: offices } = await api.platform.tenants.listOffices(SST_UUID);
        expect(offices.find((o) => o.id === first?.id)).toMatchObject({
          status,
          lifecycleStatus,
        });
      }
    );
  });

  describe("error cases", () => {
    it("answers an unknown /api/v1 route with the 404 envelope, not an HTML page", async () => {
      const { status, body } = await rawRequest("/platform/nothing-here");
      expect(status).toBe(404);
      expect(ApiErrorSchema.parse(body).error.code).toBe("ROUTE_NOT_FOUND");
    });

    it("answers 404 TENANT_NOT_FOUND for a UUID no tenant has", async () => {
      const { status, body } = await rawRequest(`/platform/tenants/${UNKNOWN_UUID}/offices`);
      expect(status).toBe(404);
      expect(ApiErrorSchema.parse(body).error.code).toBe("TENANT_NOT_FOUND");
    });

    it("answers 422 with a details entry naming tenantId for a malformed id", async () => {
      const { status, body } = await rawRequest("/platform/tenants/ten_sst/offices");
      expect(status).toBe(422);
      const envelope = ApiErrorSchema.parse(body);
      expect(envelope.error.code).toBe("VALIDATION_ERROR");
      expect(envelope.error.details?.map((d) => d.field)).toEqual(["tenantId"]);
    });

    it("answers 422 VALIDATION_ERROR for invalid pagination on offices", async () => {
      const { status, body } = await rawRequest(`/platform/tenants/${SST_UUID}/offices?page=0`);
      expect(status).toBe(422);
      const envelope = ApiErrorSchema.parse(body);
      expect(envelope.error.code).toBe("VALIDATION_ERROR");
      expect(envelope.error.details?.map((d) => d.field)).toEqual(["page"]);
    });

    it("turns a malformed offices response into ApiError INVALID_RESPONSE", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants/${SST_UUID}/offices`, () =>
          HttpResponse.json([])
        )
      );
      const error = (await api.platform.tenants.listOffices(SST_UUID).catch((e: unknown) => e)) as ApiError;
      expect(error).toBeInstanceOf(ApiError);
      expect(error.code).toBe("INVALID_RESPONSE");
    });

    it("fails only the offices request with mock_error_path=offices", async () => {
      setMockControls({ errorStatus: 500, errorPath: "offices" });
      await expect(api.platform.tenants.list()).resolves.toMatchObject({
        items: expect.any(Array),
      });
      await expect(api.platform.tenants.listOffices(SST_UUID)).rejects.toMatchObject({
        status: 500,
      });
    });
  });
});

describe("Platform Tenants & Offices mutations", () => {
  describe("happy paths", () => {
    it("creates, updates, archives, restores, and deletes an empty tenant", async () => {
      const created = await api.platform.tenants.create({
        name: "Maritime Co",
        slug: "maritime-co",
        ownerName: "Amina Rahman",
        ownerEmail: "amina@maritime.test",
        planKey: "Growth",
      });
      expect(created.slug).toBe("maritime-co");
      expect(created.lifecycleStatus).toBe("active");

      const updated = await api.platform.tenants.update(created.id, {
        name: "Maritime Corp",
        lifecycleStatus: "trial",
      });
      expect(updated.name).toBe("Maritime Corp");
      expect(updated.lifecycleStatus).toBe("trial");

      const archived = await api.platform.tenants.archive(created.id, { archived: true });
      expect(archived.status).toBe("suspended");

      const restored = await api.platform.tenants.archive(created.id, { archived: false });
      expect(restored.status).toBe("active");

      const statusSuspended = await api.platform.tenants.updateStatus(created.id, {
        status: "suspended",
        reason: "Contract test suspension",
      });
      expect(statusSuspended.status).toBe("suspended");

      const statusActive = await api.platform.tenants.updateStatus(created.id, {
        status: "active",
      });
      expect(statusActive.status).toBe("active");

      await api.platform.tenants.archive(created.id, { archived: true });
      const deleted = await api.platform.tenants.delete(created.id);
      expect(deleted).toEqual({ deleted: true, id: created.id });
    });

    it("creates an office under an active tenant", async () => {
      const office = await api.platform.tenants.createOffice(SST_UUID, {
        name: "Khulna Depot",
        slug: "khulna-depot",
        location: "Khulna",
      });
      expect(office.slug).toBe("khulna-depot");
      expect(office.location).toBe("Khulna");
    });
  });

  describe("edge cases", () => {
    it("auto-generates a unique slug when omitted on create", async () => {
      const created = await api.platform.tenants.create({ name: "Auto Slug Org" });
      expect(created.slug).toMatch(/^auto-slug-org/);
    });
  });

  describe("error cases", () => {
    it("returns 409 TENANT_SLUG_CONFLICT on duplicate slug and 422 on invalid payload", async () => {
      const duplicate = await rawRequest("/platform/tenants", {
        method: "POST",
        body: { name: "Dup", slug: "sst" },
      });
      expect(duplicate.status).toBe(409);
      expect(ApiErrorSchema.parse(duplicate.body).error.code).toBe("TENANT_SLUG_CONFLICT");

      const invalid = await rawRequest("/platform/tenants", {
        method: "POST",
        body: { name: "" },
      });
      expect(invalid.status).toBe(422);
      expect(ApiErrorSchema.parse(invalid.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 409 TENANT_NOT_ARCHIVED or TENANT_NOT_EMPTY when deleting ineligible tenants", async () => {
      const activeDel = await rawRequest(`/platform/tenants/${SST_UUID}`, { method: "DELETE" });
      expect(activeDel.status).toBe(409);
      expect(ApiErrorSchema.parse(activeDel.body).error.code).toBe("TENANT_NOT_ARCHIVED");

      await api.platform.tenants.archive(SST_UUID, { archived: true });
      const nonEmptyDel = await rawRequest(`/platform/tenants/${SST_UUID}`, { method: "DELETE" });
      expect(nonEmptyDel.status).toBe(409);
      expect(ApiErrorSchema.parse(nonEmptyDel.body).error.code).toBe("TENANT_NOT_EMPTY");
    });

    it("returns 409 TENANT_ARCHIVED when creating an office for a suspended tenant", async () => {
      await api.platform.tenants.archive(SST_UUID, { archived: true });
      const res = await rawRequest(`/platform/tenants/${SST_UUID}/offices`, {
        method: "POST",
        body: { name: "Blocked Office" },
      });
      expect(res.status).toBe(409);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("TENANT_ARCHIVED");
    });

    it("returns 404 TENANT_NOT_FOUND for unknown tenantId on mutations", async () => {
      const res = await rawRequest(`/platform/tenants/${UNKNOWN_UUID}/archive`, {
        method: "POST",
        body: { archived: true },
      });
      expect(res.status).toBe(404);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("TENANT_NOT_FOUND");
    });
  });
});
