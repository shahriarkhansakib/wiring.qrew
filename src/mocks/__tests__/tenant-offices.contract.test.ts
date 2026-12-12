import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  TENANT_WORKSPACE_ERROR_CODES,
  TenantOfficeDtoSchema,
  TenantOfficeListResponseSchema,
  TenantOverviewDtoSchema,
} from "@/contracts";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

function firstTenantId(): string {
  const tenant = getStore().getTenants()[0];
  if (!tenant) throw new Error("Expected at least one seeded tenant");
  return tenant.id;
}

describe("Tenant Overview & Offices MSW contract", () => {
  describe("happy paths", () => {
    it("reads tenant overview with offices and members", async () => {
      const tenantId = firstTenantId();
      const overview = TenantOverviewDtoSchema.parse(
        await api.tenant.workspace.getOverview(tenantId)
      );

      expect(overview.id).toBe(tenantId);
      expect(overview.officeCount).toBe(overview.offices.length);
      expect(overview.memberCount).toBe(overview.members.length);
      expect(overview.offices.length).toBeGreaterThan(0);
    });

    it("lists, creates, updates, toggles status, and deletes tenant offices", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const initial = TenantOfficeListResponseSchema.parse(
        await api.tenant.workspace.listOffices(tenantId)
      );
      expect(initial.length).toBeGreaterThan(0);

      const created = TenantOfficeDtoSchema.parse(
        await api.tenant.workspace.createOffice(tenantId, {
          name: "Chittagong Port Annex",
          slug: "ctg-port-annex",
          location: "Agrabad C/A",
        })
      );
      expect(created.tenantId).toBe(tenantId);
      expect(created.name).toBe("Chittagong Port Annex");
      expect(created.slug).toBe("ctg-port-annex");
      expect(created.location).toBe("Agrabad C/A");
      expect(created.lifecycleStatus).toBe("active");

      const candidateUser = store.getTenantMembers(tenantId)[0];
      if (candidateUser) {
        store.addOfficeStaff(created.id, {
          userId: candidateUser.userId,
          officeRole: "Office Staff",
        });
        expect(store.getOfficeStaff(created.id).length).toBeGreaterThan(0);
      }

      const updated = TenantOfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, created.id, {
          name: "Chittagong Main Annex",
          lifecycleStatus: "suspended",
        })
      );
      expect(updated.name).toBe("Chittagong Main Annex");
      expect(updated.lifecycleStatus).toBe("suspended");

      const archived = TenantOfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, created.id, {
          lifecycleStatus: "archived",
        })
      );
      expect(archived.lifecycleStatus).toBe("archived");

      await expect(api.tenant.workspace.deleteOffice(tenantId, created.id)).resolves.toBeUndefined();
      const afterDelete = TenantOfficeListResponseSchema.parse(
        await api.tenant.workspace.listOffices(tenantId)
      );
      expect(afterDelete.some((o) => o.id === created.id)).toBe(false);
      expect(store.getOfficeStaff(created.id)).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("returns empty arrays when mock_empty is enabled", async () => {
      const tenantId = firstTenantId();
      setMockControls({ empty: true });

      const offices = TenantOfficeListResponseSchema.parse(
        await api.tenant.workspace.listOffices(tenantId)
      );
      expect(offices).toEqual([]);

      const overview = TenantOverviewDtoSchema.parse(
        await api.tenant.workspace.getOverview(tenantId)
      );
      expect(overview.offices).toEqual([]);
      expect(overview.members).toEqual([]);
      expect(overview.officeCount).toBe(0);
      expect(overview.memberCount).toBe(0);
    });

    it("supports partial updates and maximum-length office names", async () => {
      const tenantId = firstTenantId();
      const longName = "O".repeat(160);
      const created = TenantOfficeDtoSchema.parse(
        await api.tenant.workspace.createOffice(tenantId, { name: longName })
      );
      expect(created.name).toBe(longName);

      const patched = TenantOfficeDtoSchema.parse(
        await api.tenant.workspace.updateOffice(tenantId, created.id, {
          location: "New Zone 42",
        })
      );
      expect(patched.name).toBe(longName);
      expect(patched.location).toBe("New Zone 42");
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR on invalid UUIDs, empty updates, or unknown fields", async () => {
      const tenantId = firstTenantId();

      const badTenantRes = await rawRequest("/tenants/not-a-uuid/overview");
      expect(badTenantRes.status).toBe(422);
      const badTenantErr = ApiErrorSchema.parse(badTenantRes.body);
      expect(badTenantErr.error.code).toBe(TENANT_WORKSPACE_ERROR_CODES.validationError);

      const offices = await api.tenant.workspace.listOffices(tenantId);
      const officeId = offices[0]!.id;

      const emptyPatchRes = await rawRequest(`/tenants/${tenantId}/offices/${officeId}`, {
        method: "PATCH",
        body: {},
      });
      expect(emptyPatchRes.status).toBe(422);
      ApiErrorSchema.parse(emptyPatchRes.body);

      const unknownFieldRes = await rawRequest(`/tenants/${tenantId}/offices`, {
        method: "POST",
        body: { name: "Valid", extraField: true },
      });
      expect(unknownFieldRes.status).toBe(422);
      ApiErrorSchema.parse(unknownFieldRes.body);
    });

    it("returns 404 TENANT_NOT_FOUND and 404 OFFICE_NOT_FOUND including cross-tenant lookups", async () => {
      const store = getStore();
      const tenants = store.getTenants();
      if (tenants.length < 2) throw new Error("Expected at least two seeded tenants");
      const [first, second] = tenants;
      const secondOffices = store.getOfficesByTenant(second!.id);
      if (secondOffices.length === 0) throw new Error("Expected second tenant to have offices");

      await expect(api.tenant.workspace.getOverview(UNKNOWN_UUID_V7)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.tenantNotFound
      );

      await expect(
        api.tenant.workspace.updateOffice(first!.id, secondOffices[0]!.id, { name: "Cross Tenant" })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.officeNotFound
      );
    });

    it("returns 409 OFFICE_SLUG_CONFLICT and 409 TENANT_ARCHIVED", async () => {
      const store = getStore();
      const tenant = store.getTenants()[0]!;
      const existingOffice = store.getOfficesByTenant(tenant.id)[0]!;

      const conflictRes = await rawRequest(`/tenants/${tenant.id}/offices`, {
        method: "POST",
        body: { name: "Duplicate Slug", slug: existingOffice.slug },
      });
      expect(conflictRes.status).toBe(409);
      const conflictErr = ApiErrorSchema.parse(conflictRes.body);
      expect(conflictErr.error.code).toBe(TENANT_WORKSPACE_ERROR_CODES.officeSlugConflict);
      expect(conflictErr.error.details?.[0]?.field).toBe("slug");

      store.updateTenant(tenant.id, { status: "Suspended" });
      await expect(
        api.tenant.workspace.createOffice(tenant.id, { name: "Blocked Office" })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.tenantArchived
      );

      await expect(
        api.tenant.workspace.updateOffice(tenant.id, existingOffice.id, { name: "Blocked Patch" })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.tenantArchived
      );

      await expect(
        api.tenant.workspace.deleteOffice(tenant.id, existingOffice.id)
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.tenantArchived
      );
    });

    it("returns 409 OFFICE_NOT_ARCHIVED when deleting an active or suspended office", async () => {
      const tenantId = firstTenantId();
      const created = await api.tenant.workspace.createOffice(tenantId, {
        name: "Unarchived Branch",
      });

      await expect(
        api.tenant.workspace.deleteOffice(tenantId, created.id)
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.officeNotArchived
      );

      await api.tenant.workspace.updateOffice(tenantId, created.id, {
        lifecycleStatus: "suspended",
      });

      await expect(
        api.tenant.workspace.deleteOffice(tenantId, created.id)
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.officeNotArchived
      );
    });
  });
});
