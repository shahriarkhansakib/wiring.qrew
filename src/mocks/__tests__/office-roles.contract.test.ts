import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_ROLE_ERROR_CODES,
  OfficeRoleDtoSchema,
  OfficeRolesStudioDtoSchema,
  OfficeRoleStaffMemberDtoSchema,
  PermissionKeySchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstOfficeId(): string {
  const store = getStore();
  const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Roles MSW contract", () => {
  describe("happy paths", () => {
    it("lists office roles with canonical permission keys, staff, and eligible members", async () => {
      const officeId = firstOfficeId();
      const studio = OfficeRolesStudioDtoSchema.parse(await api.office.roles.list(officeId));

      expect(studio.roles.length).toBeGreaterThan(0);
      expect(studio.roles.some((r) => r.isSystem)).toBe(true);
      for (const role of studio.roles) {
        for (const perm of role.permissions) {
          expect(PermissionKeySchema.safeParse(perm).success).toBe(true);
        }
      }
    });

    it("creates, updates, duplicates, and deletes a custom office role", async () => {
      const officeId = firstOfficeId();
      const created = OfficeRoleDtoSchema.parse(
        await api.office.roles.create(officeId, {
          name: "Customs Auditor",
          description: "Audits shipment files",
          color: "#2563EB",
          permissions: ["office.ops.file.read"],
        })
      );
      expect(created.name).toBe("Customs Auditor");
      expect(created.isSystem).toBe(false);

      const updated = OfficeRoleDtoSchema.parse(
        await api.office.roles.update(officeId, created.id, {
          name: "Senior Customs Auditor",
          permissions: ["office.ops.file.read", "office.crm.contact.read"],
        })
      );
      expect(updated.name).toBe("Senior Customs Auditor");
      expect(updated.permissions).toEqual(["office.ops.file.read", "office.crm.contact.read"]);

      const duplicated = OfficeRoleDtoSchema.parse(
        await api.office.roles.duplicate(officeId, updated.id)
      );
      expect(duplicated.name).toContain("Senior Customs Auditor");

      await expect(api.office.roles.delete(officeId, duplicated.id)).resolves.toBeUndefined();
      await expect(api.office.roles.delete(officeId, updated.id)).resolves.toBeUndefined();
    });

    it("assigns, reassigns, and removes an eligible tenant member", async () => {
      const officeId = firstOfficeId();
      const studio = await api.office.roles.list(officeId);
      const candidate = studio.eligibleTenantMembers[0];
      const targetRole = studio.roles[0];
      const secondRole = studio.roles[1] ?? targetRole;
      if (!candidate || !targetRole || !secondRole) {
        throw new Error("Expected eligible member and roles");
      }

      const assigned = OfficeRoleStaffMemberDtoSchema.parse(
        await api.office.roles.assignMember(officeId, {
          userId: candidate.userId,
          roleId: targetRole.id,
        })
      );
      expect(assigned.userId).toBe(candidate.userId);
      expect(assigned.officeRole).toBe(targetRole.name);

      const reassigned = OfficeRoleStaffMemberDtoSchema.parse(
        await api.office.roles.updateMemberRole(officeId, candidate.userId, {
          roleId: secondRole.id,
        })
      );
      expect(reassigned.officeRole).toBe(secondRole.name);

      await expect(api.office.roles.removeMember(officeId, candidate.userId)).resolves.toBeUndefined();
    });
  });

  describe("edge cases", () => {
    it("keeps a built-in role empty after every permission is revoked", () => {
      const officeRoles = () => getStore().getOfficeRoles(SEED_IDS.office.chittagong, SEED_IDS.tenant.sst);
      const manager = officeRoles().find((role) => role.key === "office_manager")!;

      getStore().updateOfficeRole(manager.id, { permissions: [] });

      expect(officeRoles().find((role) => role.id === manager.id)?.permissions).toEqual([]);
    });

    it("moves a built-in role saved with old keys back to the seeded ones", () => {
      const officeRoles = () => getStore().getOfficeRoles(SEED_IDS.office.chittagong, SEED_IDS.tenant.sst);
      const manager = officeRoles().find((role) => role.key === "office_manager")!;

      getStore().updateOfficeRole(manager.id, { permissions: ["client:view", "office:files:read"] });

      expect(officeRoles().find((role) => role.id === manager.id)?.permissions).toContain("office.ops.file.read");
    });

    it("resets a modified system role back to factory baseline", async () => {
      const officeId = firstOfficeId();
      const studio = await api.office.roles.list(officeId);
      const sysRole = studio.roles.find((r) => r.isSystem);
      if (!sysRole) throw new Error("Expected system role");

      const originalCount = sysRole.permissions.length;
      await api.office.roles.update(officeId, sysRole.id, { permissions: [] });
      const reset = OfficeRoleDtoSchema.parse(await api.office.roles.reset(officeId, sysRole.id));
      expect(reset.permissions.length).toBe(originalCount);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR for duplicate role name or non-canonical permission key", async () => {
      const officeId = firstOfficeId();
      await api.office.roles.create(officeId, {
        name: "Port Checker",
        permissions: ["office.ops.file.read"],
      });

      const dupRes = await rawRequest(`/offices/${officeId}/roles`, {
        method: "POST",
        body: { name: "port checker", permissions: [] },
      });
      expect(dupRes.status).toBe(422);
      const dupErr = ApiErrorSchema.parse(dupRes.body);
      expect(dupErr.error.details?.[0]?.field).toBe("name");

      const badPermRes = await rawRequest(`/offices/${officeId}/roles`, {
        method: "POST",
        body: { name: "Bad Perm", permissions: ["invalid_key"] },
      });
      expect(badPermRes.status).toBe(422);
      ApiErrorSchema.parse(badPermRes.body);
    });

    it("returns 409 ROLE_BUILT_IN on renaming or deleting a system role", async () => {
      const officeId = firstOfficeId();
      const studio = await api.office.roles.list(officeId);
      const sysRole = studio.roles.find((r) => r.isSystem);
      if (!sysRole) throw new Error("Expected system role");

      await expect(
        api.office.roles.update(officeId, sysRole.id, { name: "Renamed System" })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === OFFICE_ROLE_ERROR_CODES.roleBuiltIn
      );

      await expect(api.office.roles.delete(officeId, sysRole.id)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === OFFICE_ROLE_ERROR_CODES.roleBuiltIn
      );
    });

    it("returns 409 ROLE_IN_USE when deleting a custom role assigned to office staff", async () => {
      const officeId = firstOfficeId();
      const studio = await api.office.roles.list(officeId);
      const candidate = studio.eligibleTenantMembers[0];
      if (!candidate) throw new Error("Expected eligible member");

      const custom = await api.office.roles.create(officeId, {
        name: "Assigned Branch Role",
        permissions: ["office.ops.file.read"],
      });
      await api.office.roles.assignMember(officeId, {
        userId: candidate.userId,
        roleId: custom.id,
      });

      await expect(api.office.roles.delete(officeId, custom.id)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === OFFICE_ROLE_ERROR_CODES.roleInUse
      );
    });

    it("returns 404 USER_NOT_FOUND when assigning an unknown or cross-tenant user", async () => {
      const officeId = firstOfficeId();
      const studio = await api.office.roles.list(officeId);
      const role = studio.roles[0];
      if (!role) throw new Error("Expected role");

      await expect(
        api.office.roles.assignMember(officeId, {
          userId: UNKNOWN_UUID_V7,
          roleId: role.id,
        })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === OFFICE_ROLE_ERROR_CODES.userNotFound
      );
    });
  });
});
