import { HttpResponse, http } from "msw";
import {
  AssignOfficeRoleMemberRequestSchema,
  CreateOfficeRoleRequestSchema,
  OFFICE_ROLE_ERROR_CODES as CODES,
  UpdateOfficeRoleMemberRequestSchema,
  UpdateOfficeRoleRequestSchema,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  buildStaffDto,
  parseUuidParam,
  resolveOfficeRecord,
  toOfficeRoleDto,
} from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

const ROLES_PATH = "*/api/v1/offices/:officeId/roles";
const ROLE_PATH = "*/api/v1/offices/:officeId/roles/:roleId";
const ROLE_DUPLICATE_PATH = "*/api/v1/offices/:officeId/roles/:roleId/duplicate";
const ROLE_RESET_PATH = "*/api/v1/offices/:officeId/roles/:roleId/reset";
const ROLE_MEMBERS_PATH = "*/api/v1/offices/:officeId/roles/members";
const ROLE_MEMBER_PATH = "*/api/v1/offices/:officeId/roles/members/:userId";

export const officeRoleHandlers = [
  http.get(ROLES_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const officeSummary = {
      id: officeRecord.id,
      tenantId: officeRecord.tenantId,
      name: officeRecord.name,
      slug: officeRecord.slug,
    };

    if (currentMockControls().empty) {
      return HttpResponse.json({
        office: officeSummary,
        roles: [],
        staff: [],
        eligibleTenantMembers: [],
      });
    }

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId).map(toOfficeRoleDto);
    const tenantMembers = db.getTenantMembers(officeRecord.tenantId);
    const tenantRoleByUserId = new Map(tenantMembers.map((tm) => [tm.userId, tm.tenantRole]));
    const officeStaff = db.getOfficeStaff(officeRecord.id);
    const assignedIds = new Set(officeStaff.map((s) => s.userId));

    const staff = officeStaff.map((s) => buildStaffDto(s, tenantRoleByUserId));
    const eligibleTenantMembers = tenantMembers
      .filter((tm) => !assignedIds.has(tm.userId) && tm.user.platformRole !== "Platform Owner")
      .map((tm) => ({
        userId: tm.userId,
        name: tm.user.name,
        email: tm.user.email,
        tenantRole: tm.tenantRole,
      }));

    return HttpResponse.json({ office: officeSummary, roles, staff, eligibleTenantMembers });
  }),

  http.post(ROLES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const existing = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const cleanLower = parsedBody.data.name.trim().toLowerCase();
    if (existing.some((r) => r.name.trim().toLowerCase() === cleanLower)) {
      const msg = `An office role named "${parsedBody.data.name.trim()}" already exists in this workspace.`;
      return errorResponse(422, CODES.validationError, msg, [{ field: "name", message: msg }]);
    }

    const created = db.createOfficeRole({
      name: parsedBody.data.name,
      description: parsedBody.data.description,
      color: parsedBody.data.color,
      tenantId: officeRecord.tenantId,
      officeId: officeRecord.id,
      permissions: parsedBody.data.permissions,
    });
    notifyMockDbChanged();
    return HttpResponse.json(toOfficeRoleDto(created), { status: 201 });
  }),

  http.post(ROLE_DUPLICATE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const source = db
      .getOfficeRoles(officeRecord.id, officeRecord.tenantId)
      .find((r) => r.id === roleIdRes.id);
    if (!source) return errorResponse(404, CODES.roleNotFound, "Office role not found");

    const duplicated = db.duplicateOfficeRole(source.id, officeRecord.tenantId, officeRecord.id);
    notifyMockDbChanged();
    return HttpResponse.json(toOfficeRoleDto(duplicated), { status: 201 });
  }),

  http.post(ROLE_RESET_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const target = db
      .getOfficeRoles(officeRecord.id, officeRecord.tenantId)
      .find((r) => r.id === roleIdRes.id);
    if (!target) return errorResponse(404, CODES.roleNotFound, "Office role not found");
    if (!target.isSystem) {
      return errorResponse(
        409,
        CODES.roleNotResettable,
        "Only built-in system roles can be reset to factory baseline."
      );
    }

    const reset = db.resetOfficeRoleToDefault(target.id);
    notifyMockDbChanged();
    return HttpResponse.json(toOfficeRoleDto(reset));
  }),

  http.patch(ROLE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const target = roles.find((r) => r.id === roleIdRes.id);
    if (!target) return errorResponse(404, CODES.roleNotFound, "Office role not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.name !== undefined) {
      const nextTrimmed = parsedBody.data.name.trim();
      if (target.isSystem && nextTrimmed !== target.name) {
        return errorResponse(409, CODES.roleBuiltIn, `System role "${target.name}" cannot be renamed.`);
      }
      const nextLower = nextTrimmed.toLowerCase();
      if (roles.some((r) => r.id !== target.id && r.name.trim().toLowerCase() === nextLower)) {
        const msg = `Another office role named "${nextTrimmed}" already exists.`;
        return errorResponse(422, CODES.validationError, msg, [{ field: "name", message: msg }]);
      }
    }

    const updated = db.updateOfficeRole(target.id, {
      name: parsedBody.data.name,
      description: parsedBody.data.description,
      color: parsedBody.data.color,
      permissions: parsedBody.data.permissions,
    });
    notifyMockDbChanged();
    return HttpResponse.json(toOfficeRoleDto(updated));
  }),

  http.delete(ROLE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const target = db
      .getOfficeRoles(officeRecord.id, officeRecord.tenantId)
      .find((r) => r.id === roleIdRes.id);
    if (!target) return errorResponse(404, CODES.roleNotFound, "Office role not found");
    if (target.isSystem) {
      return errorResponse(409, CODES.roleBuiltIn, `System role "${target.name}" cannot be deleted.`);
    }

    const assignedStaff = db
      .getOfficeStaff(officeRecord.id)
      .filter((s) => s.officeRole.trim().toLowerCase() === target.name.trim().toLowerCase());
    if (assignedStaff.length > 0) {
      return errorResponse(
        409,
        CODES.roleInUse,
        `Role "${target.name}" is currently assigned to ${assignedStaff.length} staff member(s).`
      );
    }

    db.deleteOfficeRole(target.id);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),

  http.post(ROLE_MEMBERS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AssignOfficeRoleMemberRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const role = db
      .getOfficeRoles(officeRecord.id, officeRecord.tenantId)
      .find((r) => r.id === parsedBody.data.roleId);
    if (!role) return errorResponse(404, CODES.roleNotFound, "Office role not found");

    const tenantMembers = db.getTenantMembers(officeRecord.tenantId);
    const tenantMember = tenantMembers.find((tm) => tm.userId === parsedBody.data.userId);
    if (!tenantMember || tenantMember.user.platformRole === "Platform Owner") {
      return errorResponse(
        404,
        CODES.userNotFound,
        "User was not found among eligible members of this tenant."
      );
    }

    if (db.getOfficeStaff(officeRecord.id).some((s) => s.userId === parsedBody.data.userId)) {
      return errorResponse(409, CODES.memberAlreadyAssigned, "This member is already assigned to the office.");
    }

    const added = db.addOfficeStaff(officeRecord.id, {
      userId: parsedBody.data.userId,
      officeRole: role.name,
    });
    notifyMockDbChanged();
    const tenantRoleByUserId = new Map(tenantMembers.map((tm) => [tm.userId, tm.tenantRole]));
    return HttpResponse.json(buildStaffDto(added, tenantRoleByUserId), { status: 201 });
  }),

  http.patch(ROLE_MEMBER_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const userIdRes = parseUuidParam(params.userId, "userId", "user id");
    if ("response" in userIdRes) return userIdRes.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeRoleMemberRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const role = db
      .getOfficeRoles(officeRecord.id, officeRecord.tenantId)
      .find((r) => r.id === parsedBody.data.roleId);
    if (!role) return errorResponse(404, CODES.roleNotFound, "Office role not found");

    if (!db.getOfficeStaff(officeRecord.id).some((s) => s.userId === userIdRes.id)) {
      return errorResponse(404, CODES.userNotFound, "Office staff member not found");
    }

    db.updateOfficeStaffRole(officeRecord.id, userIdRes.id, role.name);
    notifyMockDbChanged();

    const refreshed = db.getOfficeStaff(officeRecord.id).find((s) => s.userId === userIdRes.id);
    if (!refreshed) return errorResponse(404, CODES.userNotFound, "Office staff member not found");
    const tenantRoleByUserId = new Map(
      db.getTenantMembers(officeRecord.tenantId).map((tm) => [tm.userId, tm.tenantRole])
    );
    return HttpResponse.json(buildStaffDto(refreshed, tenantRoleByUserId));
  }),

  http.delete(ROLE_MEMBER_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOfficeRecord(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const userIdRes = parseUuidParam(params.userId, "userId", "user id");
    if ("response" in userIdRes) return userIdRes.response;

    if (!db.getOfficeStaff(officeRecord.id).some((s) => s.userId === userIdRes.id)) {
      return errorResponse(404, CODES.userNotFound, "Office staff member not found");
    }

    db.removeOfficeStaff(officeRecord.id, userIdRes.id);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),
];
