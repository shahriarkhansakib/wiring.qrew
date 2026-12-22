import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import { ApiErrorSchema, PermissionKeySchema, RoleDtoSchema } from "@/contracts";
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
    it("lists tenant roles as a bare RoleDto array with canonical permission keys", async () => {
      const tenantId = firstTenantId();
      const roles = RoleDtoSchema.array().parse(await api.tenant.roles.list(tenantId));

      expect(roles.length).toBeGreaterThan(0);
      expect(roles.some((r) => r.isSystem)).toBe(true);
      for (const role of roles) {
        for (const perm of role.permissions) {
          expect(PermissionKeySchema.safeParse(perm).success).toBe(true);
        }
      }
    });

    it("creates, updates, and deletes a custom role", async () => {
      const tenantId = firstTenantId();
      const created = RoleDtoSchema.parse(
        await api.tenant.roles.create(tenantId, {
          name: "Port Coordinator",
          key: "port-coordinator",
          scopeType: "tenant",
          permissions: ["tenant.read", "tenant.member.read"],
        })
      );

      expect(created.name).toBe("Port Coordinator");
      expect(created.isSystem).toBe(false);

      const updated = RoleDtoSchema.parse(
        await api.tenant.roles.update(tenantId, created.id, {
          name: "Senior Port Coordinator",
          permissions: ["tenant.read"],
        })
      );
      expect(updated.name).toBe("Senior Port Coordinator");
      expect(updated.permissions).toEqual(["tenant.read"]);

      const deleted = await api.tenant.roles.delete(tenantId, created.id);
      expect(deleted).toEqual({ deleted: true });

      const afterDelete = await api.tenant.roles.list(tenantId);
      expect(afterDelete.some((r) => r.id === created.id)).toBe(false);
    });

    it("takes no role away to none", async () => {
      const tenantId = firstTenantId();
      const member = getStore()
        .getTenantMembers(tenantId)
        .find((m) => m.tenantRole !== "Tenant Owner")!;

      const cleared = await api.tenant.roles.updateMemberRole(tenantId, member.id, { roleId: null });
      expect(cleared).toEqual({ id: member.id, roleId: null, roleKey: null });
    });

    it("refuses office-scoped and owner-only permissions on a tenant role", async () => {
      const tenantId = firstTenantId();
      for (const [key, code] of [
        ["office.ops.file.read", "PERMISSION_SCOPE_INELIGIBLE"],
        ["tenant.owner.manage", "PERMISSION_OWNER_ONLY"],
      ] as const) {
        await expect(
          api.tenant.roles.create(tenantId, {
            name: `Refused ${code}`,
            key: code.toLowerCase().replaceAll("_", "-"),
            scopeType: "tenant",
            permissions: [key],
          })
        ).rejects.toMatchObject({ status: 403, code });
      }
    });

    it("updates a member base role and attaches/detaches custom tenant roles", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const member = store
        .getTenantMembers(tenantId)
        .find((m) => m.tenantRole !== "Tenant Owner");
      if (!member) throw new Error("Expected a non-admin seeded tenant member");

      const custom = RoleDtoSchema.parse(
        await api.tenant.roles.create(tenantId, {
          name: "Audit Reviewer",
          key: "audit-reviewer",
          scopeType: "tenant",
          permissions: ["shared.audit.event.read"],
        })
      );

      const updatedRole = await api.tenant.roles.updateMemberRole(tenantId, member.id, {
        roleId: custom.id,
      });
      expect(updatedRole).toEqual({ id: member.id, roleId: custom.id, roleKey: "audit-reviewer" });

      const extra = RoleDtoSchema.parse(
        await api.tenant.roles.create(tenantId, {
          name: "Member Reader",
          key: "member-reader",
          scopeType: "tenant",
          permissions: ["tenant.member.read"],
        })
      );

      const attached = await api.tenant.roles.attachMemberCustomRole(tenantId, member.id, {
        roleId: extra.id,
      });
      expect(attached.membershipId).toBe(member.id);
      expect(attached.customRoles.map((r) => r.id)).toContain(extra.id);

      const detached = await api.tenant.roles.detachMemberCustomRole(tenantId, member.id, extra.id);
      expect(detached.customRoles.map((r) => r.id)).not.toContain(extra.id);
    });
  });

  describe("edge cases", () => {
    it("allows creating a role with zero permissions", async () => {
      const tenantId = firstTenantId();
      const created = RoleDtoSchema.parse(
        await api.tenant.roles.create(tenantId, {
          name: "Empty Role",
          key: "empty-role",
          scopeType: "tenant",
          permissions: [],
        })
      );
      expect(created.permissions).toEqual([]);
    });

    it("supports office-scoped role creation with a valid officeId", async () => {
      const tenantId = firstTenantId();
      const offices = getStore().getOfficesByTenant(tenantId);
      const officeId = offices[0]?.id;
      if (!officeId) throw new Error("Expected at least one seeded office");

      const created = RoleDtoSchema.parse(
        await api.tenant.roles.create(tenantId, {
          name: "Shift Lead",
          key: "shift-lead",
          scopeType: "office",
          officeId,
          permissions: ["office.ops.file.read"],
        })
      );

      expect(created.scopeType).toBe("office");
      expect(created.officeId).toBe(officeId);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR on unknown permission key", async () => {
      const tenantId = firstTenantId();
      const badPermRes = await rawRequest(`/tenants/${tenantId}/roles`, {
        method: "POST",
        body: {
          name: "Bad Perm Role",
          key: "bad-perm-role",
          scopeType: "tenant",
          permissions: ["not.a.real.permission"],
        },
      });
      expect(badPermRes.status).toBe(422);
      const errBody = ApiErrorSchema.parse(badPermRes.body);
      expect(errBody.error.code).toBe("VALIDATION_ERROR");
      expect(errBody.error.details?.[0]?.field).toBe("permissions");
    });

    it("returns 409 CONFLICT on duplicate role name or key per tenant", async () => {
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
      expect(dupNameRes.status).toBe(409);
      const dupBody = ApiErrorSchema.parse(dupNameRes.body);
      expect(dupBody.error.code).toBe("CONFLICT");
      expect(dupBody.error.details?.[0]?.field).toBe("name");
    });

    it("returns 409 ROLE_BUILT_IN when updating or deleting a system preset role", async () => {
      const tenantId = firstTenantId();
      const roles = await api.tenant.roles.list(tenantId);
      const systemRole = roles.find((r) => r.isSystem);
      if (!systemRole) throw new Error("Expected system role");

      await expect(
        api.tenant.roles.update(tenantId, systemRole.id, { name: "Hacked" })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) && err.status === 409 && err.code === "ROLE_BUILT_IN"
      );

      await expect(api.tenant.roles.delete(tenantId, systemRole.id)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) && err.status === 409 && err.code === "ROLE_BUILT_IN"
      );
    });

    it("returns 409 ROLE_IN_USE when deleting a role assigned to a tenant member", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const member = store.getTenantMembers(tenantId)[0];
      if (!member) throw new Error("Expected at least one seeded tenant member");

      const created = await api.tenant.roles.create(tenantId, {
        name: "Assigned Role",
        key: "assigned-role-test",
        scopeType: "tenant",
        permissions: [],
      });
      await api.tenant.roles.attachMemberCustomRole(tenantId, member.id, { roleId: created.id });

      await expect(api.tenant.roles.delete(tenantId, created.id)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) && err.status === 409 && err.code === "ROLE_IN_USE"
      );
    });

    it("returns 404 for unknown role, tenant, or office", async () => {
      const tenantId = firstTenantId();

      await expect(api.tenant.roles.delete(tenantId, UNKNOWN_UUID_V7)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) && err.status === 404 && err.code === "ROLE_NOT_FOUND"
      );

      await expect(api.tenant.roles.list(UNKNOWN_UUID_V7)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) && err.status === 404 && err.code === "TENANT_NOT_FOUND"
      );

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
      expect(unknownOfficeErr.error.code).toBe("OFFICE_NOT_FOUND");
    });
  });
});
