import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  AccessSnapshotDtoSchema,
  ApiErrorSchema,
  OfficeAssignmentDtoSchema,
  PermissionKeySchema,
  RoleDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantAndOffice(): { tenantId: string; officeId: string } {
  const store = getStore();
  for (const tenant of store.getTenants()) {
    const office = store.getOfficesByTenant(tenant.id)[0];
    if (office) return { tenantId: tenant.id, officeId: office.id };
  }
  throw new Error("Expected at least one seeded tenant and office");
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Roles MSW contract", () => {
  describe("happy paths", () => {
    it("lists office roles and office member assignments on Qrew's nested routes", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const roles = RoleDtoSchema.array().parse(await api.office.roles.list(tenantId, officeId));
      const members = OfficeAssignmentDtoSchema.array().parse(
        await api.office.roles.listMembers(tenantId, officeId)
      );

      expect(roles.length).toBeGreaterThan(0);
      expect(roles.some((r) => r.isSystem)).toBe(true);
      expect(members.length).toBeGreaterThan(0);
      for (const role of roles) {
        for (const perm of role.permissions) {
          expect(PermissionKeySchema.safeParse(perm).success).toBe(true);
        }
      }
    });

    it("creates Packer with order read/update, assigns to staff, and reflects Orders-only in /me/access", async () => {
      const store = getStore();
      const { tenantId, officeId } = firstTenantAndOffice();
      const existingAssignments = await api.office.roles.listMembers(tenantId, officeId);
      const staffAssignment = existingAssignments.find((a) => a.roleKey !== "office_owner");
      if (!staffAssignment || !staffAssignment.userId) {
        throw new Error("Expected at least one assigned office staff member");
      }

      const packer = RoleDtoSchema.parse(
        await api.office.roles.create(tenantId, officeId, {
          key: "packer",
          name: "Packer",
          permissions: ["office.commerce.order.read", "office.commerce.order.update"],
        })
      );
      expect(packer.name).toBe("Packer");
      expect(packer.key).toBe("packer");
      expect(packer.isSystem).toBe(false);

      const updatedAssignment = OfficeAssignmentDtoSchema.parse(
        await api.office.roles.updateAssignment(tenantId, officeId, staffAssignment.id, {
          roleId: packer.id,
        })
      );
      expect(updatedAssignment.roleId).toBe(packer.id);
      expect(updatedAssignment.roleKey).toBe("packer");

      store.setCurrentUser(staffAssignment.userId);
      const snapshot = AccessSnapshotDtoSchema.parse(await api.account.getAccessSnapshot());
      const officeGrant = snapshot.grants.find(
        (g) => g.scope.type === "office" && g.scope.officeId === officeId
      );
      expect(officeGrant?.permissions).toEqual([
        "office.commerce.order.read",
        "office.commerce.order.update",
      ]);
    });

    it("creates, updates, attaches/detaches custom office role, and deletes when unused", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const existingAssignments = await api.office.roles.listMembers(tenantId, officeId);
      const staffAssignment = existingAssignments[0];
      if (!staffAssignment) throw new Error("Expected an office assignment");

      const created = RoleDtoSchema.parse(
        await api.office.roles.create(tenantId, officeId, {
          key: "customs-auditor",
          name: "Customs Auditor",
          permissions: ["office.ops.file.read"],
        })
      );

      const updated = RoleDtoSchema.parse(
        await api.office.roles.update(tenantId, officeId, created.id, {
          name: "Senior Customs Auditor",
          permissions: ["office.ops.file.read", "office.client.read"],
        })
      );
      expect(updated.name).toBe("Senior Customs Auditor");
      expect(updated.permissions).toEqual(["office.ops.file.read", "office.client.read"]);

      const attached = await api.office.roles.attachCustomRole(
        tenantId,
        officeId,
        staffAssignment.id,
        { roleId: updated.id }
      );
      expect(attached.customRoles.map((r) => r.id)).toContain(updated.id);

      const detached = await api.office.roles.detachCustomRole(
        tenantId,
        officeId,
        staffAssignment.id,
        updated.id
      );
      expect(detached.customRoles.map((r) => r.id)).not.toContain(updated.id);

      const deleted = await api.office.roles.delete(tenantId, officeId, updated.id);
      expect(deleted).toEqual({ deleted: true });
    });
  });

  describe("edge cases", () => {
    it("allows creating an office role with zero permissions", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const created = RoleDtoSchema.parse(
        await api.office.roles.create(tenantId, officeId, {
          key: "observer-empty",
          name: "Observer Empty",
          permissions: [],
        })
      );
      expect(created.permissions).toEqual([]);
    });

    it("keeps a built-in role empty after every permission is revoked in store", () => {
      const officeRoles = () =>
        getStore().getOfficeRoles(SEED_IDS.office.chittagong, SEED_IDS.tenant.sst);
      const manager = officeRoles().find((role) => role.key === "office_owner")!;

      getStore().updateOfficeRole(manager.id, { permissions: [] });
      expect(officeRoles().find((role) => role.id === manager.id)?.permissions).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("refuses unknown (422), tenant-scoped and owner-only (403) permission keys", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const badPermRes = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/roles`, {
        method: "POST",
        body: { key: "bad-perm", name: "Bad Perm", permissions: ["invalid.permission.key"] },
      });
      expect(badPermRes.status).toBe(422);
      const badPermErr = ApiErrorSchema.parse(badPermRes.body);
      expect(badPermErr.error.details?.[0]?.field).toBe("permissions");

      const tenantScopePermRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/roles`,
        {
          method: "POST",
          body: { key: "wrong-scope", name: "Wrong Scope", permissions: ["tenant.role.create"] },
        }
      );
      expect(tenantScopePermRes.status).toBe(403);
      const wrongScopeErr = ApiErrorSchema.parse(tenantScopePermRes.body);
      expect(wrongScopeErr.error.code).toBe("PERMISSION_SCOPE_INELIGIBLE");

      const ownerOnlyRes = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/roles`, {
        method: "POST",
        body: { key: "owner-only", name: "Owner Only", permissions: ["office.owner.manage"] },
      });
      expect(ownerOnlyRes.status).toBe(403);
      expect(ApiErrorSchema.parse(ownerOnlyRes.body).error.code).toBe("PERMISSION_OWNER_ONLY");
    });

    it("returns 409 ROLE_BUILT_IN on updating or deleting a system role", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const roles = await api.office.roles.list(tenantId, officeId);
      const sysRole = roles.find((r) => r.isSystem);
      if (!sysRole) throw new Error("Expected system role");

      await expect(
        api.office.roles.update(tenantId, officeId, sysRole.id, { name: "Renamed System" })
      ).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 409 && err.code === "ROLE_BUILT_IN"
      );

      await expect(api.office.roles.delete(tenantId, officeId, sysRole.id)).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 409 && err.code === "ROLE_BUILT_IN"
      );
    });

    it("returns 409 ROLE_IN_USE when deleting a custom role assigned to office staff", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const assignments = await api.office.roles.listMembers(tenantId, officeId);
      const assignment = assignments[0];
      if (!assignment) throw new Error("Expected office assignment");

      const custom = await api.office.roles.create(tenantId, officeId, {
        key: "assigned-branch-role",
        name: "Assigned Branch Role",
        permissions: ["office.ops.file.read"],
      });
      await api.office.roles.attachCustomRole(tenantId, officeId, assignment.id, {
        roleId: custom.id,
      });

      await expect(api.office.roles.delete(tenantId, officeId, custom.id)).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 409 && err.code === "ROLE_IN_USE"
      );
    });

    it("refuses to hand out the Office Owner role or to change an owner's assignment", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const roles = await api.office.roles.list(tenantId, officeId);
      const owner = roles.find((r) => r.key === "office_owner")!;
      const assignments = await api.office.roles.listMembers(tenantId, officeId);
      const staff = assignments.find((a) => a.roleKey !== "office_owner")!;
      const held = assignments.find((a) => a.roleKey === "office_owner")!;
      const refused = (err: unknown) =>
        isApiError(err) && err.status === 403 && err.code === "OWNER_ROLE_ASSIGNMENT_FORBIDDEN";

      await expect(
        api.office.roles.updateAssignment(tenantId, officeId, staff.id, { roleId: owner.id })
      ).rejects.toSatisfy(refused);
      await expect(
        api.office.roles.updateAssignment(tenantId, officeId, held.id, { roleId: null })
      ).rejects.toSatisfy(refused);
    });

    it("returns 404 MEMBER_NOT_FOUND when assigning an unknown membership", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const roles = await api.office.roles.list(tenantId, officeId);
      const role = roles.find((r) => !r.isSystem);
      if (!role) throw new Error("Expected custom role");

      await expect(
        api.office.roles.assignMember(tenantId, officeId, {
          membershipId: UNKNOWN_UUID_V7,
          roleId: role.id,
        })
      ).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 404 && err.code === "MEMBER_NOT_FOUND"
      );
    });

    it("returns 403 ROLE_MANAGEMENT_DISABLED when switch is off and actor lacks office.settings.update", async () => {
      const store = getStore();
      const { tenantId, officeId } = firstTenantAndOffice();
      const roles = await api.office.roles.list(tenantId, officeId);
      const custom = await api.office.roles.create(tenantId, officeId, {
        key: "temp-role",
        name: "Temp Role",
        permissions: ["office.ops.file.read"],
      });

      // Switch to Nusrat (Office Staff — lacks office.settings.update) while switch is off.
      store.setCurrentUser(SEED_IDS.user.nusrat);

      const createRes = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/roles`, {
        method: "POST",
        body: { key: "blocked-role", name: "Blocked Role", permissions: [] },
      });
      expect(createRes.status).toBe(403);
      expect(ApiErrorSchema.parse(createRes.body).error.code).toBe("ROLE_MANAGEMENT_DISABLED");

      const patchRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/roles/${custom.id}`,
        {
          method: "PATCH",
          body: { name: "Blocked Rename" },
        }
      );
      expect(patchRes.status).toBe(403);
      expect(ApiErrorSchema.parse(patchRes.body).error.code).toBe("ROLE_MANAGEMENT_DISABLED");

      const deleteRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/roles/${custom.id}`,
        { method: "DELETE" }
      );
      expect(deleteRes.status).toBe(403);
      expect(ApiErrorSchema.parse(deleteRes.body).error.code).toBe("ROLE_MANAGEMENT_DISABLED");

      // Reading roles still succeeds even when switch is off and user lacks office_config.
      const readRes = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/roles`, {
        method: "GET",
      });
      expect(readRes.status).toBe(200);
      expect(RoleDtoSchema.array().parse(readRes.body).length).toBeGreaterThanOrEqual(roles.length);
    });
  });
});
