import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  AssignableOfficeRoleDtoSchema,
  OfficeAssignmentDtoSchema,
  OfficeOwnershipResponseDtoSchema,
  OfficeWithOwnerDtoSchema,
} from "@/contracts";
import { can, hasOfficeAccess } from "@/lib/access";
import { SEED_IDS } from "@/lib/seed-ids";
import { buildAccessSnapshot } from "../handlers/access";
import { setupMockApi } from "./helpers";

const getStore = setupMockApi();

const TENANT = SEED_IDS.tenant.sst;
const OFFICE = SEED_IDS.office.chittagong;
/** Seeded Tenant Owner, who also owns the Chittagong office. */
const TENANT_OWNER = SEED_IDS.user.rafiq;
/** Seeded Tenant Manager in the office: no ownership key in either scope until made owner. */
const MANAGER = SEED_IDS.user.jack;

function membershipOf(userId: string) {
  const membership = getStore().data.tenantMembers.find(
    (m) => m.tenantId === TENANT && m.userId === userId
  );
  if (!membership) throw new Error("Expected a seeded membership");
  return membership;
}

function signInAs(userId: string) {
  const store = getStore();
  const user = store.data.users.find((u) => u.id === userId)!;
  store.getCurrentUser = () => ({ ...user, avatar: "" });
}

/** A tenant person who is not in the office under test. */
function outsider() {
  const store = getStore();
  const inOffice = new Set(
    store.data.officeStaff.filter((s) => s.officeId === OFFICE).map((s) => s.userId)
  );
  const member = store.data.tenantMembers.find(
    (m) =>
      m.tenantId === TENANT &&
      !inOffice.has(m.userId) &&
      store.data.users.find((u) => u.id === m.userId)?.platformRole !== "Platform Owner"
  );
  if (!member) throw new Error("Expected a tenant person outside the office");
  return member;
}

async function ownerOf(officeId: string) {
  const offices = await api.tenant.workspace.listOffices(TENANT);
  return OfficeWithOwnerDtoSchema.parse(offices.find((o) => o.id === officeId)).owner;
}

async function assignableRole() {
  const roles = await api.tenant.workspace.listAssignableOfficeRoles(TENANT, OFFICE);
  const role = roles[0];
  if (!role) throw new Error("Expected an assignable role");
  return AssignableOfficeRoleDtoSchema.parse(role);
}

async function refusal(promise: Promise<unknown>): Promise<[number, string]> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e
  );
  if (!isApiError(error)) throw new Error("Expected an ApiError");
  return [error.status, error.code];
}

const workspace = api.tenant.workspace;

describe("Office ownership MSW contract (Qrew)", () => {
  describe("happy paths", () => {
    it("lets the Tenant Owner own a new office and open it", async () => {
      signInAs(TENANT_OWNER);
      const office = await workspace.createOffice(TENANT, { name: "Annex", slug: "annex" });
      expect(await ownerOf(office.id)).toBeNull();

      const self = membershipOf(TENANT_OWNER);
      const result = await workspace.assignOfficeOwner(TENANT, office.id, {
        membershipId: self.id,
      });
      OfficeOwnershipResponseDtoSchema.parse(result);
      expect(result.previousOwnerMembershipId).toBeNull();
      expect(hasOfficeAccess(buildAccessSnapshot(getStore()), office.id)).toBe(true);
    });

    it("lets the Office Owner transfer to a member, moving access at once", async () => {
      signInAs(TENANT_OWNER);
      const target = outsider();
      await workspace.addMemberToOffice(TENANT, OFFICE, {
        membershipId: target.id,
        roleId: (await assignableRole()).id,
      });
      await workspace.assignOfficeOwner(TENANT, OFFICE, {
        membershipId: membershipOf(MANAGER).id,
      });

      signInAs(MANAGER);
      const result = await workspace.transferOfficeOwnership(TENANT, OFFICE, {
        targetMembershipId: target.id,
      });
      expect(result.owner.membershipId).toBe(target.id);
      const scope = { type: "office" as const, tenantId: TENANT, officeId: OFFICE };
      const after = buildAccessSnapshot(getStore());
      expect(can(after, "office.owner.transfer", scope).allowed).toBe(false);
      // The old owner stays in the office without a role.
      const staff = getStore().data.officeStaff.find(
        (s) => s.officeId === OFFICE && s.userId === MANAGER
      );
      expect(staff).toMatchObject({ officeRole: "", status: "Active" });
    });

    it("adds any tenant person to an office with a non-owner role", async () => {
      signInAs(TENANT_OWNER);
      const target = outsider();
      const role = await assignableRole();
      const added = await workspace.addMemberToOffice(TENANT, OFFICE, {
        membershipId: target.id,
        roleId: role.id,
      });
      expect(OfficeAssignmentDtoSchema.parse(added).roleId).toBe(role.id);
    });
  });

  describe("edge cases", () => {
    it("changes nothing when the current owner is assigned again", async () => {
      signInAs(TENANT_OWNER);
      const current = await ownerOf(OFFICE);
      const result = await workspace.assignOfficeOwner(TENANT, OFFICE, {
        membershipId: current!.membershipId,
      });
      expect(result.previousOwnerMembershipId).toBe(current!.membershipId);
      expect(await ownerOf(OFFICE)).toEqual(current);
    });

    it("never offers the owner role to the add-to-office picker", async () => {
      signInAs(TENANT_OWNER);
      const roles = await workspace.listAssignableOfficeRoles(TENANT, OFFICE);
      expect(roles.map((r) => r.key)).not.toContain("office_owner");
    });

    it("re-adds a revoked person with the chosen role only", async () => {
      signInAs(TENANT_OWNER);
      const target = outsider();
      const role = await assignableRole();
      const body = { membershipId: target.id, roleId: role.id };
      const first = await workspace.addMemberToOffice(TENANT, OFFICE, body);
      const staff = getStore().data.officeStaff.find((s) => s.id === first.id)!;
      staff.status = "Revoked";
      staff.customRoleIds = [role.id];

      const again = await workspace.addMemberToOffice(TENANT, OFFICE, body);
      expect(again.id).toBe(first.id);
      expect(again.customRoles).toEqual([]);
      expect(again.status).toBe("active");
    });
  });

  describe("error cases", () => {
    it("refuses assign, roles, add and transfer without the key", async () => {
      signInAs(MANAGER);
      const membershipId = membershipOf(MANAGER).id;
      const forbidden = [403, "FORBIDDEN"];
      expect(
        await refusal(workspace.assignOfficeOwner(TENANT, OFFICE, { membershipId }))
      ).toEqual(forbidden);
      expect(await refusal(workspace.listAssignableOfficeRoles(TENANT, OFFICE))).toEqual(forbidden);
      expect(
        await refusal(
          workspace.addMemberToOffice(TENANT, OFFICE, { membershipId, roleId: membershipId })
        )
      ).toEqual(forbidden);
      expect(
        await refusal(
          workspace.transferOfficeOwnership(TENANT, OFFICE, { targetMembershipId: membershipId })
        )
      ).toEqual(forbidden);
    });

    it("refuses an inactive person and a transfer to someone outside the office", async () => {
      signInAs(TENANT_OWNER);
      const target = outsider();
      expect(
        await refusal(
          workspace.transferOfficeOwnership(TENANT, OFFICE, { targetMembershipId: target.id })
        )
      ).toEqual([404, "OFFICE_ASSIGNMENT_NOT_FOUND"]);
      target.status = "Suspended";
      expect(
        await refusal(
          workspace.assignOfficeOwner(TENANT, OFFICE, { membershipId: target.id })
        )
      ).toEqual([403, "TENANT_MEMBERSHIP_INACTIVE"]);
    });

    it("refuses the owner role and a person already in the office", async () => {
      signInAs(TENANT_OWNER);
      const ownerRole = getStore()
        .getOfficeRoles(OFFICE, TENANT)
        .find((r) => r.key === "office_owner")!;
      expect(
        await refusal(
          workspace.addMemberToOffice(TENANT, OFFICE, {
            membershipId: outsider().id,
            roleId: ownerRole.id,
          })
        )
      ).toEqual([403, "OWNER_ROLE_ASSIGNMENT_FORBIDDEN"]);
      expect(
        await refusal(
          workspace.addMemberToOffice(TENANT, OFFICE, {
            membershipId: membershipOf(MANAGER).id,
            roleId: (await assignableRole()).id,
          })
        )
      ).toEqual([409, "OFFICE_MEMBER_ALREADY_EXISTS"]);
    });

    it("protects the owner from revoke, re-role, suspend and removal", async () => {
      signInAs(TENANT_OWNER);
      const owner = membershipOf(MANAGER);
      await workspace.assignOfficeOwner(TENANT, OFFICE, { membershipId: owner.id });
      const assignment = getStore().data.officeStaff.find(
        (s) => s.officeId === OFFICE && s.userId === MANAGER
      )!;
      const refused = [409, "OFFICE_OWNER_PROTECTED"];
      for (const body of [{ status: "revoked" as const }, { roleId: null }]) {
        expect(
          await refusal(api.office.roles.updateAssignment(TENANT, OFFICE, assignment.id, body))
        ).toEqual(refused);
      }
      expect(
        await refusal(workspace.updateMemberStatus(TENANT, owner.id, { status: "suspended" }))
      ).toEqual(refused);
      expect(await refusal(workspace.removeMember(TENANT, owner.id))).toEqual(refused);
    });
  });
});
