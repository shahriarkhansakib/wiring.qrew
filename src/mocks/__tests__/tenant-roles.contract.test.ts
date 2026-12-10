import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  PermissionKeySchema,
  TENANT_ROLE_ERROR_CODES,
  TenantRolesListDtoSchema,
  TenantStudioRoleDtoSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantId(): string {
  const tenant = getStore().getTenants()[0];
  if (!tenant) throw new Error("Expected at least one seeded tenant");
  return tenant.id;
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Tenant Roles MSW contract", () => {
  describe("happy paths", () => {
    it("lists tenant roles with canonical permission keys and offices", async () => {
      const tenantId = firstTenantId();
      const res = TenantRolesListDtoSchema.parse(await api.tenant.roles.list(tenantId));

      expect(res.roles.length).toBeGreaterThan(0);
      expect(res.offices.length).toBeGreaterThan(0);
      expect(res.roles.some((r) => r.isSystem)).toBe(true);
      for (const role of res.roles) {
        for (const perm of role.permissions) {
          expect(PermissionKeySchema.safeParse(perm).success).toBe(true);
        }
      }
    });

    it("renames an in-use role while keeping member assignments synchronized", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const member = store.getTenantMembers(tenantId)[0];
      if (!member) throw new Error("Expected at least one seeded tenant member");

      const created = await api.tenant.roles.create(tenantId, {
        name: "Original Role",
        key: "original-role",
        scopeType: "tenant",
        permissions: ["tenant:overview:read"],
      });
      store.updateTenantMemberRole(tenantId, member.userId, created.name);

      const renamed = TenantStudioRoleDtoSchema.parse(
        await api.tenant.roles.update(tenantId, created.id, {
          name: "Renamed Role",
        })
      );
      expect(renamed.name).toBe("Renamed Role");
      const refreshed = store.getTenantMembers(tenantId).find((m) => m.userId === member.userId);
      expect(refreshed?.tenantRole).toBe("Renamed Role");
    });

    it("creates, updates, and deletes a custom role", async () => {
      const tenantId = firstTenantId();
      const created = TenantStudioRoleDtoSchema.parse(
        await api.tenant.roles.create(tenantId, {
          name: "Port Coordinator",
          key: "port-coordinator",
          color: "#1abc9c",
          scopeType: "tenant",
          permissions: ["tenant:overview:read", "office:files:read"],
        })
      );

      expect(created.name).toBe("Port Coordinator");
      expect(created.isSystem).toBe(false);

      const updated = TenantStudioRoleDtoSchema.parse(
        await api.tenant.roles.update(tenantId, created.id, {
          name: "Senior Port Coordinator",
          permissions: ["tenant:overview:read"],
        })
      );
      expect(updated.name).toBe("Senior Port Coordinator");
      expect(updated.permissions).toEqual(["tenant:overview:read"]);

      await expect(api.tenant.roles.delete(tenantId, created.id)).resolves.toBeUndefined();

      const afterDelete = await api.tenant.roles.list(tenantId);
      expect(afterDelete.roles.some((r) => r.id === created.id)).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("supports office-scoped role creation with a valid officeId", async () => {
      const tenantId = firstTenantId();
      const { offices } = await api.tenant.roles.list(tenantId);
      const officeId = offices[0]?.id ?? null;

      const created = TenantStudioRoleDtoSchema.parse(
        await api.tenant.roles.create(tenantId, {
          name: "Shift Lead",
          key: "shift-lead",
          scopeType: "office",
          officeId,
          permissions: ["office:files:read"],
        })
      );

      expect(created.scopeType).toBe("office");
      expect(created.officeId).toBe(officeId);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR on duplicate role name or key per tenant", async () => {
      const tenantId = firstTenantId();
      await api.tenant.roles.create(tenantId, {
        name: "Dispatch Lead",
        key: "dispatch-lead",
        scopeType: "tenant",
        permissions: [],
      });

      const dupNameRes = await rawRequest(`/tenants/${tenantId}/roles`, {
        method: "POST",
        body: {
          name: "dispatch lead",
          key: "dispatch-lead-2",
          scopeType: "tenant",
          permissions: [],
        },
      });
      expect(dupNameRes.status).toBe(422);
      const dupBody = ApiErrorSchema.parse(dupNameRes.body);
      expect(dupBody.error.code).toBe(TENANT_ROLE_ERROR_CODES.validationError);
      expect(dupBody.error.details?.[0]?.field).toBe("name");
    });

    it("returns 409 ROLE_BUILT_IN when updating or deleting a system preset role", async () => {
      const tenantId = firstTenantId();
      const { roles } = await api.tenant.roles.list(tenantId);
      const systemRole = roles.find((r) => r.isSystem);
      if (!systemRole) throw new Error("Expected system role");

      await expect(
        api.tenant.roles.update(tenantId, systemRole.id, { name: "Hacked" })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_ROLE_ERROR_CODES.roleBuiltIn
      );

      await expect(api.tenant.roles.delete(tenantId, systemRole.id)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_ROLE_ERROR_CODES.roleBuiltIn
      );
    });

    it("returns 409 ROLE_IN_USE when deleting a role assigned to a tenant member", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const member = store.getTenantMembers(tenantId)[0];
      if (!member) throw new Error("Expected at least one seeded tenant member");

      const created = await api.tenant.roles.create(tenantId, {
        name: member.tenantRole === "Tenant Manager" ? "InUse Role Test" : "Assigned Role",
        key: "assigned-role-test",
        scopeType: "tenant",
        permissions: [],
      });
      store.updateTenantMemberRole(tenantId, member.userId, created.name);

      await expect(api.tenant.roles.delete(tenantId, created.id)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_ROLE_ERROR_CODES.roleInUse
      );
    });

    it("returns 404 ROLE_NOT_FOUND for unknown role and 404 TENANT_NOT_FOUND for unknown tenant", async () => {
      const tenantId = firstTenantId();

      await expect(api.tenant.roles.delete(tenantId, UNKNOWN_UUID_V7)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_ROLE_ERROR_CODES.roleNotFound
      );

      await expect(api.tenant.roles.list(UNKNOWN_UUID_V7)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_ROLE_ERROR_CODES.tenantNotFound
      );
    });

    it("returns 422 VALIDATION_ERROR on unknown body fields or invalid JSON", async () => {
      const tenantId = firstTenantId();
      const strictRes = await rawRequest(`/tenants/${tenantId}/roles`, {
        method: "POST",
        body: {
          name: "Valid Name",
          key: "valid-key",
          scopeType: "tenant",
          permissions: [],
          extraField: true,
        },
      });
      expect(strictRes.status).toBe(422);
      ApiErrorSchema.parse(strictRes.body);

      const badPermRes = await rawRequest(`/tenants/${tenantId}/roles`, {
        method: "POST",
        body: {
          name: "Bad Perm Role",
          key: "bad-perm-role",
          scopeType: "tenant",
          permissions: ["invalid_key"],
        },
      });
      expect(badPermRes.status).toBe(422);
      ApiErrorSchema.parse(badPermRes.body);

      const missingOfficeRes = await rawRequest(`/tenants/${tenantId}/roles`, {
        method: "POST",
        body: {
          name: "Missing Office Role",
          key: "missing-office-role",
          scopeType: "office",
          permissions: [],
        },
      });
      expect(missingOfficeRes.status).toBe(422);
      ApiErrorSchema.parse(missingOfficeRes.body);

      const unknownOfficeRes = await rawRequest(`/tenants/${tenantId}/roles`, {
        method: "POST",
        body: {
          name: "Unknown Office Role",
          key: "unknown-office-role",
          scopeType: "office",
          officeId: UNKNOWN_UUID_V7,
          permissions: [],
        },
      });
      expect(unknownOfficeRes.status).toBe(404);
      const unknownOfficeErr = ApiErrorSchema.parse(unknownOfficeRes.body);
      expect(unknownOfficeErr.error.code).toBe(TENANT_ROLE_ERROR_CODES.officeNotFound);
    });
  });
});
