import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  PlatformTenantListItemDtoSchema,
  PlatformTenantListResponseSchema,
  PlatformTenantOfficeListResponseSchema,
  PlatformTenantSummaryDtoSchema,
} from "@/contracts";
import { setMockControls } from "../inject";
import { server } from "../node";
import { rawRequest, TEST_API_BASE_URL, setupMockApi } from "./helpers";
import { SEED_IDS } from "@/lib/seed-ids";

const getStore = setupMockApi();

const SST_UUID = SEED_IDS.tenant.sst;
const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("GET /api/v1/platform/tenants", () => {
  describe("happy paths", () => {
    it("returns a bare array that parses with the contract", async () => {
      const { status, body } = await rawRequest("/platform/tenants");
      expect(status).toBe(200);
      const parsed = PlatformTenantListResponseSchema.parse(body);
      expect(parsed).toHaveLength(getStore().getTenants().length);
    });

    it("keeps every item valid against qrew1's unedited PlatformTenantSummaryDto", async () => {
      const { body } = await rawRequest("/platform/tenants");
      for (const item of body as unknown[]) {
        expect(PlatformTenantSummaryDtoSchema.safeParse(item).success).toBe(true);
      }
    });

    it("maps a seed tenant field for field", async () => {
      const tenants = await api.platform.tenants.list();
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
        ownerEmail: source?.ownerEmail,
        planKey: "Enterprise",
        lifecycleStatus: "active",
      });
    });

    it("keeps the proposed list item a strict superset of qrew1's summary", () => {
      const summaryKeys = Object.keys(PlatformTenantSummaryDtoSchema.shape);
      const itemKeys = Object.keys(PlatformTenantListItemDtoSchema.shape);
      expect(itemKeys).toEqual(expect.arrayContaining(summaryKeys));
      expect(itemKeys.filter((k) => !summaryKeys.includes(k)).sort()).toEqual([
        "lifecycleStatus",
        "ownerEmail",
        "ownerName",
        "planKey",
      ]);
    });

    it("reports a suspended tenant as status suspended", async () => {
      getStore().updateTenant(SEED_IDS.tenant.apex, { status: "Suspended" });
      const tenants = await api.platform.tenants.list();
      const apex = tenants.find((t) => t.id === SEED_IDS.tenant.apex);
      expect(apex?.status).toBe("suspended");
      expect(apex?.lifecycleStatus).toBe("suspended");
    });
  });

  describe("edge cases", () => {
    it("returns [] when there are no tenants", async () => {
      getStore().data.tenants = [];
      const { status, body } = await rawRequest("/platform/tenants");
      expect(status).toBe(200);
      expect(PlatformTenantListResponseSchema.parse(body)).toEqual([]);
    });

    it("returns [] with ?mock_empty=1", async () => {
      setMockControls({ empty: true });
      expect(await api.platform.tenants.list()).toEqual([]);
    });

    it("keeps qrew1 status active for trial, expired, pending and cancelled tenants", async () => {
      const statuses = ["Trial", "Expired", "Pending", "Cancelled"];
      const ids = getStore().getTenants().slice(0, statuses.length).map((t) => t.id);
      ids.forEach((id, i) => getStore().updateTenant(id, { status: statuses[i] }));
      const tenants = await api.platform.tenants.list();
      ids.forEach((id, i) => {
        const item = tenants.find((t) => t.id === id);
        expect(item?.status).toBe("active");
        expect(item?.lifecycleStatus).toBe(statuses[i].toLowerCase());
      });
    });

    it("round-trips a long Bangla tenant name, which gets the fallback slug", async () => {
      const name = `মেঘনা লজিস্টিক্স ${"অ".repeat(200)}`;
      const created = getStore().createTenant({ name, ownerName: "Mina", ownerEmail: "m@example.com" });
      const tenants = await api.platform.tenants.list();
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

    it("turns a malformed response into ApiError INVALID_RESPONSE instead of crashing", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants`, () =>
          HttpResponse.json([{ id: "ten_sst", name: 42 }])
        )
      );
      const error = (await api.platform.tenants.list().catch((e: unknown) => e)) as ApiError;
      expect(error).toBeInstanceOf(ApiError);
      expect(error.code).toBe("INVALID_RESPONSE");
      expect(error.details.map((d) => d.field)).toEqual(
        expect.arrayContaining(["0.id", "0.name"])
      );
    });
  });
});

describe("GET /api/v1/platform/tenants/{tenantId}/offices (proposed)", () => {
  describe("happy paths", () => {
    it("returns the tenant's offices, parsing with the contract", async () => {
      const { status, body } = await rawRequest(`/platform/tenants/${SST_UUID}/offices`);
      expect(status).toBe(200);
      const offices = PlatformTenantOfficeListResponseSchema.parse(body);
      const source = getStore().getOfficesByTenant(SEED_IDS.tenant.sst);
      expect(offices.map((o) => o.name)).toEqual(source.map((o) => o.name));
      expect(offices.every((o) => o.tenantId === SST_UUID)).toBe(true);
    });

    it("carries location and staff count for each office", async () => {
      const offices = await api.platform.tenants.listOffices(SST_UUID);
      const source = getStore().getOfficesByTenant(SEED_IDS.tenant.sst)[0];
      expect(offices[0]).toMatchObject({
        id: source.id,
        location: source.location,
        staffCount: source.staffCount,
        status: "active",
      });
    });
  });

  describe("edge cases", () => {
    it("returns [] for a tenant without offices", async () => {
      getStore().data.offices = getStore().data.offices.filter((o) => o.tenantId !== SEED_IDS.tenant.sst);
      expect(await api.platform.tenants.listOffices(SST_UUID)).toEqual([]);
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
        const offices = await api.platform.tenants.listOffices(SST_UUID);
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

    it("fails only the offices request with mock_error_path=offices", async () => {
      setMockControls({ errorStatus: 500, errorPath: "offices" });
      await expect(api.platform.tenants.list()).resolves.toBeInstanceOf(Array);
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
