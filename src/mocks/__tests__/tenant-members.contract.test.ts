import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  TENANT_WORKSPACE_ERROR_CODES,
  TenantMemberDtoSchema,
  TenantMembersDirectoryDtoSchema,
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

describe("Tenant Members MSW contract", () => {
  describe("happy paths", () => {
    it("reads member directory, invites a new user, updates role, and cascades removal", async () => {
      const store = getStore();
      const tenantId = firstTenantId();

      const directory = TenantMembersDirectoryDtoSchema.parse(
        await api.tenant.workspace.listMembers(tenantId)
      );
      expect(directory.members.length).toBeGreaterThan(0);
      expect(directory.assignableRoles.length).toBeGreaterThanOrEqual(3);

      const added = TenantMemberDtoSchema.parse(
        await api.tenant.workspace.addMember(tenantId, {
          name: "Farhan Sadik",
          email: "farhan.sadik@example.com",
          tenantRole: "Tenant Manager",
        })
      );
      expect(added.tenantRole).toBe("Tenant Manager");
      expect(added.user.email).toBe("farhan.sadik@example.com");

      const firstOffice = store.getOfficesByTenant(tenantId)[0];
      if (firstOffice) {
        store.addOfficeStaff(firstOffice.id, { userId: added.userId, officeRole: "Office Staff" });
        expect(
          store.getOfficeStaff(firstOffice.id).some((s) => s.userId === added.userId)
        ).toBe(true);
      }

      const updated = TenantMemberDtoSchema.parse(
        await api.tenant.workspace.updateMemberRole(tenantId, added.userId, {
          tenantRole: "Tenant Member",
        })
      );
      expect(updated.tenantRole).toBe("Tenant Member");

      await expect(
        api.tenant.workspace.removeMember(tenantId, added.userId)
      ).resolves.toBeUndefined();

      const afterDelete = TenantMembersDirectoryDtoSchema.parse(
        await api.tenant.workspace.listMembers(tenantId)
      );
      expect(afterDelete.members.some((m) => m.userId === added.userId)).toBe(false);
      if (firstOffice) {
        expect(
          store.getOfficeStaff(firstOffice.id).some((s) => s.userId === added.userId)
        ).toBe(false);
      }
    });

    it("adds an existing candidate platform user by userId", async () => {
      const tenantId = firstTenantId();
      const directory = await api.tenant.workspace.listMembers(tenantId);
      const candidate = directory.candidateUsers.find((u) => u.platformRole !== "Platform Owner");
      if (!candidate) throw new Error("Expected a non-owner candidate user");

      const added = TenantMemberDtoSchema.parse(
        await api.tenant.workspace.addMember(tenantId, {
          userId: candidate.id,
          tenantRole: "Tenant Member",
        })
      );
      expect(added.userId).toBe(candidate.id);
    });
  });

  describe("edge cases", () => {
    it("returns empty members while preserving assignableRoles when mock_empty is set", async () => {
      const tenantId = firstTenantId();
      setMockControls({ empty: true });

      const directory = TenantMembersDirectoryDtoSchema.parse(
        await api.tenant.workspace.listMembers(tenantId)
      );
      expect(directory.members).toEqual([]);
      expect(directory.assignableRoles.length).toBeGreaterThan(0);
    });

    it("allows assigning a custom studio role created for the tenant", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const customRole = store.createTenantStudioRole(tenantId, {
        name: "Operations Auditor",
        key: "operations_auditor",
        color: "#0ea5e9",
        scopeType: "tenant",
        permissions: ["tenant:overview:read"],
      });

      const created = TenantMemberDtoSchema.parse(
        await api.tenant.workspace.addMember(tenantId, {
          name: "Auditor User",
          email: "auditor@example.com",
          tenantRole: customRole.name,
        })
      );
      expect(created.tenantRole).toBe("Operations Auditor");
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR on missing user/email, invalid email, or unknown role", async () => {
      const tenantId = firstTenantId();

      const missingTarget = await rawRequest(`/tenants/${tenantId}/members`, {
        method: "POST",
        body: { tenantRole: "Tenant Member" },
      });
      expect(missingTarget.status).toBe(422);
      ApiErrorSchema.parse(missingTarget.body);

      const badEmail = await rawRequest(`/tenants/${tenantId}/members`, {
        method: "POST",
        body: { email: "not-an-email", tenantRole: "Tenant Member" },
      });
      expect(badEmail.status).toBe(422);
      ApiErrorSchema.parse(badEmail.body);

      const unknownRole = await rawRequest(`/tenants/${tenantId}/members`, {
        method: "POST",
        body: { email: "valid@example.com", tenantRole: "Nonexistent Role" },
      });
      expect(unknownRole.status).toBe(422);
      const roleErr = ApiErrorSchema.parse(unknownRole.body);
      expect(roleErr.error.details?.[0]?.field).toBe("tenantRole");
    });

    it("returns 404 for unknown tenant, user, or member", async () => {
      const tenantId = firstTenantId();

      await expect(api.tenant.workspace.listMembers(UNKNOWN_UUID_V7)).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.tenantNotFound
      );

      await expect(
        api.tenant.workspace.addMember(tenantId, {
          userId: UNKNOWN_UUID_V7,
          tenantRole: "Tenant Member",
        })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.userNotFound
      );

      await expect(
        api.tenant.workspace.updateMemberRole(tenantId, UNKNOWN_UUID_V7, {
          tenantRole: "Tenant Manager",
        })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 404 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.memberNotFound
      );
    });

    it("returns 409 MEMBER_ALREADY_EXISTS and 409 PLATFORM_OWNER_RESTRICTED", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const existingMember = store.getTenantMembers(tenantId)[0]!;

      await expect(
        api.tenant.workspace.addMember(tenantId, {
          userId: existingMember.userId,
          tenantRole: "Tenant Member",
        })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.memberAlreadyExists
      );

      const platformOwner = store
        .getPlatformUsers()
        .find((u) => u.platformRole === "Platform Owner");
      if (!platformOwner) throw new Error("Expected a seeded Platform Owner user");

      await expect(
        api.tenant.workspace.addMember(tenantId, {
          userId: platformOwner.id,
          tenantRole: "Tenant Admin",
        })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.platformOwnerRestricted
      );

      await api.tenant.workspace.addMember(tenantId, {
        userId: platformOwner.id,
        tenantRole: "Tenant Member",
      });

      await expect(
        api.tenant.workspace.updateMemberRole(tenantId, platformOwner.id, {
          tenantRole: "Tenant Admin",
        })
      ).rejects.toSatisfy(
        (err: unknown) =>
          isApiError(err) &&
          err.status === 409 &&
          err.code === TENANT_WORKSPACE_ERROR_CODES.platformOwnerRestricted
      );
    });
  });
});
