import { SEED_IDS } from "@/lib/seed-ids";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  OfficeAssignmentDtoSchema,
  TenantInvitationDtoSchema,
  TenantMemberDtoSchema,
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

describe("Tenant Members & Invitations MSW contract (Qrew)", () => {
  describe("happy paths", () => {
    it("lists members, invites staff with optional office role, and revokes an invitation", async () => {
      const tenantId = firstTenantId();

      const members = z.array(TenantMemberDtoSchema).parse(
        await api.tenant.workspace.listMembers(tenantId)
      );
      expect(members.length).toBeGreaterThan(0);

      const roles = await api.tenant.roles.list(tenantId);
      const staffTenantRole = roles.find(
        (r) => r.scopeType === "tenant" && r.key !== "tenant_owner"
      );
      if (!staffTenantRole) throw new Error("Expected a non-owner tenant role");

      const offices = await api.tenant.workspace.listOffices(tenantId);
      const firstOffice = offices[0];
      const officeRoles = firstOffice
        ? (await api.office.roles.list(tenantId, firstOffice.id)).filter((r) => !r.isSystem)
        : [];

      const invite = TenantInvitationDtoSchema.parse(
        await api.tenant.workspace.createInvitation(tenantId, {
          email: "new.staff@example.com",
          roleId: staffTenantRole.id,
          ...(firstOffice && officeRoles[0]
            ? { officeId: firstOffice.id, officeRoleId: officeRoles[0].id }
            : {}),
        })
      );
      expect(invite.email).toBe("new.staff@example.com");
      expect(invite.status).toBe("pending");
      if (firstOffice && officeRoles[0]) {
        expect(invite.officeId).toBe(firstOffice.id);
        expect(invite.officeRoleId).toBe(officeRoles[0].id);
      }

      const listedInvites = z.array(TenantInvitationDtoSchema).parse(
        await api.tenant.workspace.listInvitations(tenantId)
      );
      expect(listedInvites.some((i) => i.id === invite.id)).toBe(true);

      const revoked = await api.tenant.workspace.revokeInvitation(tenantId, invite.id);
      expect(revoked).toEqual({ id: invite.id, status: "revoked" });
    });

    it("updates member role, suspends/reactivates, and removes a non-owner member", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const added = store.addTenantMember(tenantId, {
        name: "Farhan Sadik",
        email: "farhan.sadik@example.com",
        tenantRole: "Tenant Member",
      });

      const roles = await api.tenant.roles.list(tenantId);
      const managerRole = roles.find(
        (r) => r.scopeType === "tenant" && r.name.toLowerCase().includes("manager")
      );
      if (managerRole) {
        const roleUpdated = await api.tenant.roles.updateMemberRole(tenantId, added.id, {
          roleId: managerRole.id,
        });
        expect(roleUpdated.roleId).toBe(managerRole.id);
      }

      const suspended = await api.tenant.workspace.updateMemberStatus(tenantId, added.id, {
        status: "suspended",
      });
      expect(suspended).toEqual({ id: added.id, status: "suspended" });

      const reactivated = await api.tenant.workspace.updateMemberStatus(tenantId, added.id, {
        status: "active",
      });
      expect(reactivated).toEqual({ id: added.id, status: "active" });

      const removed = await api.tenant.workspace.removeMember(tenantId, added.id);
      expect(removed.deleted).toBe(true);
      expect(removed.id).toBe(added.id);

      const afterDelete = await api.tenant.workspace.listMembers(tenantId);
      expect(afterDelete.some((m) => m.id === added.id)).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("invites and keeps a member with no role", async () => {
      const tenantId = firstTenantId();
      const invite = TenantInvitationDtoSchema.parse(
        await api.tenant.workspace.createInvitation(tenantId, {
          email: "no.role@example.com",
          roleId: null,
        })
      );
      expect(invite.roleName).toBeNull();

      const added = getStore().addTenantMember(tenantId, {
        name: "No Role",
        email: "no.role.member@example.com",
        tenantRole: "",
      });
      const members = z.array(TenantMemberDtoSchema).parse(
        await api.tenant.workspace.listMembers(tenantId)
      );
      expect(members.find((m) => m.id === added.id)?.roleId).toBeNull();
    });

    it("returns [] when mock_empty is enabled", async () => {
      const tenantId = firstTenantId();
      setMockControls({ empty: true });

      expect(await api.tenant.workspace.listMembers(tenantId)).toEqual([]);
      expect(await api.tenant.workspace.listInvitations(tenantId)).toEqual([]);
    });

    it("supports a tenant with one office and a member holding roles in two offices", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      const officeA = await api.tenant.workspace.createOffice(tenantId, {
        name: "Branch Alpha",
        slug: "branch-alpha",
      });
      const officeB = await api.tenant.workspace.createOffice(tenantId, {
        name: "Branch Beta",
        slug: "branch-beta",
      });
      // A new office starts with nothing granted; role writes need the roles module.
      const signedIn = store.getCurrentUser().id;
      store.setCurrentUser(SEED_IDS.user.sakib);
      for (const office of [officeA, officeB]) {
        await api.platform.modules.updateOfficeModules(tenantId, office.id, {
          granted: ["members", "roles", "clients"],
          enabled: ["members", "roles", "clients"],
        });
      }
      store.setCurrentUser(signedIn);

      const added = store.addTenantMember(tenantId, {
        name: "Multi Office Staff",
        email: "multi.office@example.com",
        tenantRole: "Tenant Member",
      });

      const roleA = await api.office.roles.create(tenantId, officeA.id, {
        key: "gate-clerk",
        name: "Gate Clerk",
        permissions: ["office.client.read"],
      });

      const assignA = OfficeAssignmentDtoSchema.parse(
        await api.office.roles.assignMember(tenantId, officeA.id, {
          membershipId: added.id,
          roleId: roleA.id,
        })
      );
      const assignB = OfficeAssignmentDtoSchema.parse(
        await api.office.roles.assignMember(tenantId, officeB.id, {
          membershipId: added.id,
          roleId: null,
        })
      );

      expect(assignA.officeId).toBe(officeA.id);
      expect(assignB.officeId).toBe(officeB.id);
      expect(assignA.roleName).toBe("Gate Clerk");
      expect(assignB.roleName).toBeNull();

      const members = await api.tenant.workspace.listMembers(tenantId);
      const multiMember = members.find((m) => m.id === added.id);
      expect(multiMember?.officeAssignments.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("error cases", () => {
    it("returns 409 when inviting an existing member or duplicating a pending invitation", async () => {
      const tenantId = firstTenantId();
      const members = await api.tenant.workspace.listMembers(tenantId);
      const existing = members[0];
      const roles = await api.tenant.roles.list(tenantId);
      const tenantRole = roles.find((r) => r.scopeType === "tenant")!;

      const dupMemberErr = await api.tenant.workspace
        .createInvitation(tenantId, {
          email: existing.email,
          roleId: tenantRole.id,
        })
        .catch((e: unknown) => e);
      expect(isApiError(dupMemberErr)).toBe(true);
      if (isApiError(dupMemberErr)) {
        expect(dupMemberErr.status).toBe(409);
        expect(dupMemberErr.code).toBe("MEMBER_ALREADY_EXISTS");
      }

      await api.tenant.workspace.createInvitation(tenantId, {
        email: "pending.staff@example.com",
        roleId: tenantRole.id,
      });

      const dupInviteErr = await api.tenant.workspace
        .createInvitation(tenantId, {
          email: "pending.staff@example.com",
          roleId: tenantRole.id,
        })
        .catch((e: unknown) => e);
      expect(isApiError(dupInviteErr)).toBe(true);
      if (isApiError(dupInviteErr)) {
        expect(dupInviteErr.status).toBe(409);
        expect(dupInviteErr.code).toBe("INVITATION_ALREADY_PENDING");
      }
    });

    it("refuses an invitation that would hand out an owner role", async () => {
      const tenantId = firstTenantId();
      const owner = (await api.tenant.roles.list(tenantId)).find((r) => r.key === "tenant_owner")!;

      await expect(
        api.tenant.workspace.createInvitation(tenantId, {
          email: "would.be.owner@example.com",
          roleId: owner.id,
        })
      ).rejects.toSatisfy(
        (err: unknown) => isApiError(err) && err.status === 403 && err.code === "OWNER_INVITE_FORBIDDEN"
      );
    });

    it("protects a Tenant Owner from a non-owner and from deletion", async () => {
      const tenantId = firstTenantId();
      const owner = (await api.tenant.workspace.listMembers(tenantId)).find(
        (m) => m.roleKey === "tenant_owner"
      )!;

      await expect(api.tenant.workspace.removeMember(tenantId, owner.id)).rejects.toMatchObject({
        code: "OWNER_DELETE_FORBIDDEN",
      });
      getStore().setCurrentUser(SEED_IDS.user.jack);
      await expect(
        api.tenant.workspace.updateMemberStatus(tenantId, owner.id, { status: "suspended" })
      ).rejects.toMatchObject({ code: "OWNER_PROTECTION_DENIED" });
      await expect(
        api.tenant.roles.updateMemberRole(tenantId, owner.id, { roleId: null })
      ).rejects.toMatchObject({ code: "OWNER_PROTECTION_DENIED" });
    });

    it("refuses suspending or removing the last active owner/admin with 409", async () => {
      const store = getStore();
      const tenantId = firstTenantId();
      let members = await api.tenant.workspace.listMembers(tenantId);
      let admins = members.filter(
        (m) =>
          m.status === "active" &&
          (m.roleKey === "tenant_owner" ||
            m.roleKey === "tenant_admin" ||
            m.roleName?.toLowerCase() === "tenant owner" ||
            m.roleName?.toLowerCase() === "tenant admin")
      );
      if (admins.length === 0) {
        store.addTenantMember(tenantId, {
          name: "Sole Admin",
          email: "sole.admin@example.com",
          tenantRole: "Tenant Owner",
        });
        members = await api.tenant.workspace.listMembers(tenantId);
        admins = members.filter(
          (m) =>
            m.status === "active" &&
            (m.roleKey === "tenant_owner" ||
              m.roleKey === "tenant_admin" ||
              m.roleName?.toLowerCase() === "tenant owner" ||
              m.roleName?.toLowerCase() === "tenant admin")
        );
      }
      for (const extra of admins.slice(1)) {
        await api.tenant.workspace.removeMember(tenantId, extra.id);
      }
      const lastOwner = admins[0];

      const suspendErr = await api.tenant.workspace
        .updateMemberStatus(tenantId, lastOwner.id, { status: "suspended" })
        .catch((e: unknown) => e);
      expect(isApiError(suspendErr)).toBe(true);
      if (isApiError(suspendErr)) {
        expect(suspendErr.status).toBe(409);
        expect(suspendErr.code).toBe("LAST_OWNER_PROTECTED");
      }

      const removeErr = await api.tenant.workspace
        .removeMember(tenantId, lastOwner.id)
        .catch((e: unknown) => e);
      expect(isApiError(removeErr)).toBe(true);
      if (isApiError(removeErr)) {
        expect(removeErr.status).toBe(403);
        expect(removeErr.code).toBe("OWNER_DELETE_FORBIDDEN");
      }
    });

    it("returns 422 on invalid UUIDv7 params and 404 for unknown resources", async () => {
      const bad = await rawRequest("/tenants/bad-id/members");
      expect(bad.status).toBe(422);
      expect(ApiErrorSchema.parse(bad.body).error.code).toBe("VALIDATION_ERROR");

      const missing = await rawRequest(`/tenants/${UNKNOWN_UUID_V7}/members`);
      expect(missing.status).toBe(404);
      expect(ApiErrorSchema.parse(missing.body).error.code).toBe("TENANT_NOT_FOUND");
    });
  });
});
