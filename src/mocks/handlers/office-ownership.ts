import { HttpResponse, http } from "msw";
import {
  AddTenantMemberToOfficeRequestSchema,
  AssignOfficeOwnerRequestSchema,
  TransferOfficeOwnershipRequestSchema,
  type AssignableOfficeRoleDto,
  type OfficeOwnershipResponseDto,
  type PermissionKey,
} from "@/contracts";
import { can } from "@/lib/access";
import type { DataStore } from "@/lib/data-store";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import {
  findOfficeOwnerStaff,
  moveOfficeOwnership,
  officeOwnerDto,
} from "../office-ownership";
import {
  buildOfficeAssignmentDto,
  isOwnerRole,
  ownerRoleAssignmentRefusal,
  resolveTenantAndOffice,
  toOfficeRoleDto,
} from "../office-role-mappers";
import { parseJsonBody } from "../office-state";
import { buildAccessSnapshot } from "./access";

const OFFICE_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId";

function allows(
  db: DataStore,
  key: PermissionKey,
  scope: Parameters<typeof can>[2]
): boolean {
  return can(buildAccessSnapshot(db), key, scope).allowed;
}

const forbidden = () =>
  errorResponse(403, "FORBIDDEN", "You do not have permission to perform this action");

const activeOfficeNotFound = () =>
  errorResponse(404, "OFFICE_NOT_FOUND", "Active office not found in this tenant");

/** The membership, or the refusal Qrew gives for a missing or inactive one. */
function activeMembership(db: DataStore, tenantId: string, membershipId: string) {
  const membership = db.data.tenantMembers.find(
    (m) => m.tenantId === tenantId && m.id === membershipId
  );
  const user = db.data.users.find((u) => u.id === membership?.userId);
  // Platform Owner principals never hold customer office roles (ADR-0006).
  if (!membership || !user || user.platformRole === "Platform Owner") {
    return {
      response: errorResponse(404, "MEMBERSHIP_NOT_FOUND", "Tenant membership not found"),
    };
  }
  if ((membership.status ?? "Active").toLowerCase() !== "active") {
    return {
      response: errorResponse(
        403,
        "TENANT_MEMBERSHIP_INACTIVE",
        "This tenant member is not active"
      ),
    };
  }
  return { userId: membership.userId };
}

function ownershipBody(
  db: DataStore,
  officeId: string,
  previousOwnerMembershipId: string | null
): OfficeOwnershipResponseDto {
  return { officeId, owner: officeOwnerDto(db, officeId)!, previousOwnerMembershipId };
}

/**
 * Office ownership and the tenant-side add-to-office route (Qrew ADR-0011 sections 3 and 4,
 * `apps/api/src/modules/tenancy`).
 */
export const officeOwnershipHandlers = [
  http.put(`${OFFICE_PATH}/owner`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { tenantId, officeRecord } = resolved;
    if (!allows(db, "tenant.office.assign_owner", { type: "tenant", tenantId })) {
      return forbidden();
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const body = AssignOfficeOwnerRequestSchema.safeParse(json.body);
    if (!body.success) return validationErrorResponse(body.error);

    const target = activeMembership(db, tenantId, body.data.membershipId);
    if ("response" in target) return target.response;

    const previous = officeOwnerDto(db, officeRecord.id);
    moveOfficeOwnership(db, officeRecord.id, target.userId);
    notifyMockDbChanged();
    return HttpResponse.json(
      ownershipBody(db, officeRecord.id, previous?.membershipId ?? null)
    );
  }),

  http.post(`${OFFICE_PATH}/ownership/transfer`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { tenantId, officeRecord } = resolved;
    const actsForTenant = allows(db, "tenant.office.assign_owner", { type: "tenant", tenantId });
    const officeScope = { type: "office" as const, tenantId, officeId: officeRecord.id };
    if (!actsForTenant && !allows(db, "office.owner.transfer", officeScope)) return forbidden();

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const body = TransferOfficeOwnershipRequestSchema.safeParse(json.body);
    if (!body.success) return validationErrorResponse(body.error);

    if (officeRecord.status.toLowerCase() === "archived") return activeOfficeNotFound();
    const current = findOfficeOwnerStaff(db, officeRecord.id);
    if (!actsForTenant && current?.userId !== db.getCurrentUser().id) {
      return errorResponse(
        403,
        "OWNER_TRANSFER_FORBIDDEN",
        "Only the Office Owner or the Tenant Owner can transfer office ownership"
      );
    }

    const target = activeMembership(db, tenantId, body.data.targetMembershipId);
    if ("response" in target) return target.response;
    const assigned = db.data.officeStaff.some(
      (s) =>
        s.officeId === officeRecord.id &&
        s.userId === target.userId &&
        s.status.toLowerCase() !== "revoked"
    );
    if (!assigned) {
      return errorResponse(
        404,
        "OFFICE_ASSIGNMENT_NOT_FOUND",
        "The new owner must be an active member of this office"
      );
    }

    const previous = officeOwnerDto(db, officeRecord.id);
    moveOfficeOwnership(db, officeRecord.id, target.userId);
    notifyMockDbChanged();
    return HttpResponse.json(
      ownershipBody(db, officeRecord.id, previous?.membershipId ?? null)
    );
  }),

  http.get(`${OFFICE_PATH}/assignable-roles`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { tenantId, officeRecord } = resolved;
    if (!allows(db, "tenant.office.member.assign", { type: "tenant", tenantId })) {
      return forbidden();
    }
    if (officeRecord.status.toLowerCase() === "archived") return activeOfficeNotFound();

    const roles: AssignableOfficeRoleDto[] = db
      .getOfficeRoles(officeRecord.id, tenantId)
      .filter((role) => !isOwnerRole(role))
      .map(toOfficeRoleDto)
      .map(({ id, key, name }) => ({ id, key, name }));
    return HttpResponse.json(roles);
  }),

  http.post(`${OFFICE_PATH}/tenant-members`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { tenantId, officeRecord } = resolved;
    if (!allows(db, "tenant.office.member.assign", { type: "tenant", tenantId })) {
      return forbidden();
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const body = AddTenantMemberToOfficeRequestSchema.safeParse(json.body);
    if (!body.success) return validationErrorResponse(body.error);

    if (officeRecord.status.toLowerCase() === "archived") return activeOfficeNotFound();
    const roles = db.getOfficeRoles(officeRecord.id, tenantId);
    const role = roles.find((r) => r.id === body.data.roleId);
    if (!role) return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
    if (isOwnerRole(role)) return ownerRoleAssignmentRefusal();
    const target = activeMembership(db, tenantId, body.data.membershipId);
    if ("response" in target) return target.response;

    let staff = db.data.officeStaff.find(
      (s) => s.officeId === officeRecord.id && s.userId === target.userId
    );
    if (staff && staff.status.toLowerCase() !== "revoked") {
      return errorResponse(
        409,
        "OFFICE_MEMBER_ALREADY_EXISTS",
        "This person is already a member of the office"
      );
    }
    if (!staff) {
      const added = db.addOfficeStaff(officeRecord.id, {
        userId: target.userId,
        officeRole: role.name,
      });
      staff = db.data.officeStaff.find((s) => s.id === added.id)!;
    }
    // A re-added person gets the chosen role only, not what they held before.
    staff.officeRole = role.name;
    staff.customRoleIds = [];
    staff.status = "Active";
    db.save();
    notifyMockDbChanged();

    const tenantMembers = db.data.tenantMembers.filter((m) => m.tenantId === tenantId);
    return HttpResponse.json(
      buildOfficeAssignmentDto(db, officeRecord, staff, roles, tenantMembers),
      { status: 201 }
    );
  }),
];
