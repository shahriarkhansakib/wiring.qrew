import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  AcceptInvitationResponseDtoSchema,
  InvitationPreviewDtoSchema,
  TenantInvitationDtoSchema,
} from "@/contracts";
import { can } from "@/lib/access";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildAccessSnapshot } from "../handlers/access";
import { findInvitationById, getMockInvitationToken } from "../invitations-state";
import {
  getPlatformOfficeModulesState,
  updatePlatformOfficeModulesState,
} from "../office-modules-state";
import { setupMockApi } from "./helpers";

const getStore = setupMockApi();

const TENANT = SEED_IDS.tenant.sst;
const TENANT_SLUG = "sst";
const OFFICE = SEED_IDS.office.chittagong;
const OTHER_OFFICE = SEED_IDS.office.mongla;
const TENANT_OWNER = SEED_IDS.user.rafiq;
const MANAGER = SEED_IDS.user.jack;

function signInAs(userId: string) {
  const store = getStore();
  if (!store.setCurrentUser(userId)) {
    throw new Error(`Expected seeded user ${userId}`);
  }
}

function grantOwnerAccessToOtherOffice() {
  const store = getStore();
  const membership = store.data.tenantMembers.find(
    (m) => m.tenantId === TENANT && m.userId === TENANT_OWNER
  );
  if (!membership) throw new Error("Expected Tenant Owner membership");
  return api.tenant.workspace.assignOfficeOwner(TENANT, OTHER_OFFICE, {
    membershipId: membership.id,
  });
}

function customOfficeRole(officeId: string) {
  const role = getStore()
    .getOfficeRoles(officeId, TENANT)
    .find((r) => !r.isSystem);
  if (!role) throw new Error(`Expected a custom role in office ${officeId}`);
  return role;
}

function inviteToken(invitationId: string): string {
  const token = getMockInvitationToken(getStore(), TENANT, invitationId);
  if (!token) throw new Error(`Expected mock token for invitation ${invitationId}`);
  return token;
}

async function refusal(promise: Promise<unknown>): Promise<[number, string]> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e
  );
  if (!isApiError(error)) throw new Error("Expected an ApiError");
  return [error.status, error.code];
}

describe("Office invitations MSW contract (Qrew #140)", () => {
  describe("happy paths", () => {
    it("invites a new person with an office role, previews, accepts, and opens only that office", async () => {
      signInAs(TENANT_OWNER);
      const role = customOfficeRole(OFFICE);
      const created = TenantInvitationDtoSchema.parse(
        await api.office.roles.createInvitation(TENANT, OFFICE, {
          email: "new.office.member@qrew.demo",
          roleId: role.id,
        })
      );
      expect(created.officeId).toBe(OFFICE);
      expect(created.roleId).toBeNull();
      expect(created.officeRoleId).toBe(role.id);
      expect(created.status).toBe("pending");

      const officeList = await api.office.roles.listInvitations(TENANT, OFFICE);
      expect(officeList.map((i) => i.id)).toContain(created.id);

      const tenantList = await api.tenant.workspace.listInvitations(TENANT);
      expect(tenantList.map((i) => i.id)).toContain(created.id);

      const token = inviteToken(created.id);
      const preview = InvitationPreviewDtoSchema.parse(
        await api.auth.previewInvitation(TENANT_SLUG, token)
      );
      expect(preview.officeName).toBe(created.officeName);
      expect(preview.roleName).toBe(role.name);

      const accepted = AcceptInvitationResponseDtoSchema.parse(
        await api.auth.acceptInvitation(TENANT_SLUG, {
          token,
          name: "Nadia Rahman",
          password: "OfficePassword#2026",
        })
      );
      expect(accepted.officeId).toBe(OFFICE);
      expect(accepted.roleKey).toBeNull();
      expect(accepted.defaultRedirectPath).toBe(`/t/${TENANT_SLUG}/offices/${OFFICE}`);

      const snapshot = buildAccessSnapshot(getStore());
      expect(can(snapshot, "tenant.read", { type: "tenant", tenantId: TENANT }).allowed).toBe(false);
    });

    it("invites a new person without a role and previews as Member", async () => {
      signInAs(TENANT_OWNER);
      const created = await api.office.roles.createInvitation(TENANT, OFFICE, {
        email: "no.role.invite@qrew.demo",
        roleId: null,
      });
      const preview = await api.auth.previewInvitation(TENANT_SLUG, inviteToken(created.id));
      expect(preview.roleName).toBe("Member");
      expect(created.officeRoleId).toBeNull();
    });

    it("revokes a pending office invitation", async () => {
      signInAs(TENANT_OWNER);
      const created = await api.office.roles.createInvitation(TENANT, OFFICE, {
        email: "revoke.me@qrew.demo",
      });
      const revoked = await api.office.roles.revokeInvitation(TENANT, OFFICE, created.id);
      expect(revoked).toEqual({ id: created.id, status: "revoked" });

      const list = await api.office.roles.listInvitations(TENANT, OFFICE);
      expect(list.find((i) => i.id === created.id)?.status).toBe("revoked");
    });
  });

  describe("edge cases", () => {
    it("lets an existing active tenant member accept an office invitation without name/password and keeps their tenant role", async () => {
      signInAs(TENANT_OWNER);
      const store = getStore();
      const existing = store.addTenantMember(TENANT, {
        name: "Existing Person",
        email: "existing.tenant@qrew.demo",
        tenantRole: "Tenant Manager",
      });
      const created = await api.office.roles.createInvitation(TENANT, OFFICE, {
        email: existing.user.email,
        roleId: customOfficeRole(OFFICE).id,
      });

      const accepted = AcceptInvitationResponseDtoSchema.parse(
        await api.auth.acceptInvitation(TENANT_SLUG, { token: inviteToken(created.id) })
      );
      expect(accepted.membershipId).toBe(existing.id);
      expect(accepted.officeId).toBe(OFFICE);
      expect(accepted.defaultRedirectPath).toBe(`/t/${TENANT_SLUG}/offices/${OFFICE}`);

      const after = store.data.tenantMembers.find((m) => m.id === existing.id)!;
      expect(after.tenantRole).toBe("Tenant Manager");
    });

    it("allows two offices to invite the same email concurrently", async () => {
      signInAs(TENANT_OWNER);
      await grantOwnerAccessToOtherOffice();
      const email = "shared.candidate@qrew.demo";
      const first = await api.office.roles.createInvitation(TENANT, OFFICE, { email });
      const second = await api.office.roles.createInvitation(TENANT, OTHER_OFFICE, { email });

      expect(first.id).not.toBe(second.id);
      expect(first.officeId).toBe(OFFICE);
      expect(second.officeId).toBe(OTHER_OFFICE);
      expect((await api.office.roles.listInvitations(TENANT, OFFICE)).map((i) => i.id)).not.toContain(
        second.id
      );
    });

    it("revokes an expired pending invitation when re-inviting the same email", async () => {
      signInAs(TENANT_OWNER);
      const email = "reinvite@qrew.demo";
      const first = await api.office.roles.createInvitation(TENANT, OFFICE, { email });
      const record = findInvitationById(getStore(), TENANT, first.id)!;
      record.dto = {
        ...record.dto,
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      };

      const second = await api.office.roles.createInvitation(TENANT, OFFICE, { email });
      expect(second.id).not.toBe(first.id);
      expect(findInvitationById(getStore(), TENANT, first.id)?.dto.status).toBe("revoked");
    });
  });

  describe("error cases", () => {
    it("keeps a tenant invitation that names the office with the tenant: not listed, revoked or accepted as the office's own", async () => {
      signInAs(TENANT_OWNER);
      const store = getStore();
      const tenantRole = store
        .getTenantStudioRoles(TENANT)
        .find((r) => r.scopeType === "tenant" && !r.isSystem)!;
      const email = "from.tenant@qrew.demo";
      const invite = await api.tenant.workspace.createInvitation(TENANT, {
        email,
        roleId: tenantRole.id,
        officeId: OFFICE,
      });

      const listed = await api.office.roles.listInvitations(TENANT, OFFICE);
      expect(listed.map((i) => i.id)).not.toContain(invite.id);
      expect(await refusal(api.office.roles.revokeInvitation(TENANT, OFFICE, invite.id))).toEqual([
        404,
        "INVITATION_NOT_FOUND",
      ]);

      // The person joins another way first: the tenant role must not be dropped silently.
      store.addTenantMember(TENANT, { name: "Already Here", email, tenantRole: "" });
      expect(
        await refusal(api.auth.acceptInvitation(TENANT_SLUG, { token: inviteToken(invite.id) }))
      ).toEqual([409, "MEMBER_ALREADY_EXISTS"]);
      expect(findInvitationById(store, TENANT, invite.id)?.dto.status).toBe("pending");
    });

    it("refuses a tenant invitation without a tenant role", async () => {
      signInAs(TENANT_OWNER);
      for (const roleId of [null, undefined]) {
        const body = { email: "no.role@qrew.demo", roleId } as unknown as Parameters<
          typeof api.tenant.workspace.createInvitation
        >[1];
        expect(await refusal(api.tenant.workspace.createInvitation(TENANT, body))).toEqual([
          422,
          "VALIDATION_ERROR",
        ]);
      }
    });

    it("names no fields when a new person sends no name and password, as Qrew does", async () => {
      signInAs(TENANT_OWNER);
      const invite = await api.office.roles.createInvitation(TENANT, OFFICE, {
        email: "ticked.by.mistake@qrew.demo",
      });
      const error = await api.auth
        .acceptInvitation(TENANT_SLUG, { token: inviteToken(invite.id) })
        .catch((e: unknown) => e);
      expect(isApiError(error) && error.status).toBe(422);
      expect(isApiError(error) && (error.details ?? [])).toEqual([]);
    });

    it("refuses office invitations when caller lacks office.member.add or members module is disabled", async () => {
      signInAs(TENANT_OWNER);
      const store = getStore();
      const readOnly = store.addTenantMember(TENANT, {
        name: "No Invite Rights",
        email: "no.invite.rights@qrew.demo",
        tenantRole: "",
      });
      store.addOfficeStaff(OFFICE, { userId: readOnly.userId, officeRole: "" });
      signInAs(readOnly.userId);
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, { email: "nope@qrew.demo" })
        )
      ).toEqual([403, "FORBIDDEN"]);

      signInAs(TENANT_OWNER);
      const currentModules = getPlatformOfficeModulesState(getStore(), TENANT, OFFICE);
      const disabledResult = updatePlatformOfficeModulesState(
        getStore(),
        TENANT,
        OFFICE,
        {
          granted: currentModules.granted,
          enabled: [],
        },
        null
      );
      expect(disabledResult.ok).toBe(true);
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, { email: "disabled@qrew.demo" })
        )
      ).toEqual([403, "MODULE_DISABLED"]);
    });

    it("refuses office_owner role, tenant roles, and roles from another office", async () => {
      signInAs(TENANT_OWNER);
      await grantOwnerAccessToOtherOffice();
      const ownerRole = getStore()
        .getOfficeRoles(OFFICE, TENANT)
        .find((r) => r.key === "office_owner")!;
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, {
            email: "owner.role@qrew.demo",
            roleId: ownerRole.id,
          })
        )
      ).toEqual([403, "OWNER_ROLE_ASSIGNMENT_FORBIDDEN"]);

      const otherRole = await api.office.roles.create(TENANT, OTHER_OFFICE, {
        name: "Other Office Only",
        key: "other_office_only",
        permissions: ["office.member.read"],
      });
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, {
            email: "cross.office@qrew.demo",
            roleId: otherRole.id,
          })
        )
      ).toEqual([403, "CROSS_OFFICE_ROLE_DENIED"]);

      const tenantRole = getStore()
        .getTenantStudioRoles(TENANT)
        .find((r) => r.scopeType === "tenant" && !r.isSystem)!;
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, {
            email: "tenant.role@qrew.demo",
            roleId: tenantRole.id,
          })
        )
      ).toEqual([403, "CROSS_OFFICE_ROLE_DENIED"]);
    });

    it("refuses inactive tenant members, existing office members, and duplicate pending invites", async () => {
      signInAs(TENANT_OWNER);
      const store = getStore();
      const inactive = store.addTenantMember(TENANT, {
        name: "Suspended User",
        email: "suspended@qrew.demo",
        tenantRole: "",
      });
      store.data.tenantMembers.find((m) => m.id === inactive.id)!.status = "Suspended";
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, { email: "suspended@qrew.demo" })
        )
      ).toEqual([403, "TENANT_MEMBERSHIP_INACTIVE"]);

      const managerUser = store.data.users.find((u) => u.id === MANAGER)!;
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, { email: managerUser.email })
        )
      ).toEqual([409, "OFFICE_MEMBER_ALREADY_EXISTS"]);

      await api.office.roles.createInvitation(TENANT, OFFICE, { email: "dup@qrew.demo" });
      expect(
        await refusal(
          api.office.roles.createInvitation(TENANT, OFFICE, { email: "dup@qrew.demo" })
        )
      ).toEqual([409, "INVITATION_ALREADY_PENDING"]);
    });

    it("refuses revoking another office's or non-pending invitation, and refuses invalid accept states", async () => {
      signInAs(TENANT_OWNER);
      await grantOwnerAccessToOtherOffice();
      const otherInvite = await api.office.roles.createInvitation(TENANT, OTHER_OFFICE, {
        email: "other@qrew.demo",
      });
      expect(
        await refusal(api.office.roles.revokeInvitation(TENANT, OFFICE, otherInvite.id))
      ).toEqual([404, "INVITATION_NOT_FOUND"]);

      const invite = await api.office.roles.createInvitation(TENANT, OFFICE, {
        email: "states@qrew.demo",
      });
      const token = inviteToken(invite.id);
      expect(await refusal(api.auth.acceptInvitation(TENANT_SLUG, { token }))).toEqual([
        422,
        "VALIDATION_ERROR",
      ]);

      await api.office.roles.revokeInvitation(TENANT, OFFICE, invite.id);
      expect(await refusal(api.office.roles.revokeInvitation(TENANT, OFFICE, invite.id))).toEqual([
        409,
        "INVITATION_NOT_PENDING",
      ]);
      expect(
        await refusal(
          api.auth.acceptInvitation(TENANT_SLUG, {
            token,
            name: "Late User",
            password: "Password#2026",
          })
        )
      ).toEqual([409, "INVITATION_UNAVAILABLE"]);

      const expInvite = await api.office.roles.createInvitation(TENANT, OFFICE, {
        email: "exp@qrew.demo",
      });
      const expRecord = findInvitationById(getStore(), TENANT, expInvite.id)!;
      expRecord.dto = {
        ...expRecord.dto,
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      };
      expect(
        await refusal(
          api.auth.acceptInvitation(TENANT_SLUG, {
            token: inviteToken(expInvite.id),
            name: "Expired User",
            password: "Password#2026",
          })
        )
      ).toEqual([409, "INVITATION_EXPIRED"]);
    });
  });
});
