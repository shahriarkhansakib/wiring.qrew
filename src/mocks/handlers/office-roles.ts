import { HttpResponse, http } from "msw";
import {
  AssignCustomRoleRequestSchema,
  AssignOfficeMemberRequestSchema,
  CreateOfficeCustomRoleRequestSchema,
  UpdateCustomRoleRequestSchema,
  UpdateOfficeAssignmentRequestSchema,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  buildAssignmentCustomRoles,
  buildOfficeAssignmentDto,
  isOwnerRole,
  ownerRoleAssignmentRefusal,
  parseUuidParam,
  requireOfficeRoleWriteAllowed,
  resolveTenantAndOffice,
  toOfficeRoleDto,
  validateRolePermissionKeys,
} from "../office-role-mappers";
import { isOfficeOwnerStaff, officeOwnerProtectedRefusal, refuseOwnerChange } from "../office-ownership";
import { parseJsonBody } from "../office-state";

const ROLES_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/roles";
const ROLE_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/roles/:roleId";
const MEMBERS_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/members";
const MEMBER_ASSIGNMENT_PATH =
  "*/api/v1/tenants/:tenantId/offices/:officeId/members/:assignmentId";
const MEMBER_CUSTOM_ROLES_PATH =
  "*/api/v1/tenants/:tenantId/offices/:officeId/members/:assignmentId/custom-roles";
const MEMBER_CUSTOM_ROLE_PATH =
  "*/api/v1/tenants/:tenantId/offices/:officeId/members/:assignmentId/custom-roles/:roleId";

export const officeRoleHandlers = [
  http.get(ROLES_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    if (currentMockControls().empty) {
      return HttpResponse.json([]);
    }

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId).map(toOfficeRoleDto);
    return HttpResponse.json(roles);
  }),

  http.post(ROLES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const writeDenied = requireOfficeRoleWriteAllowed(db, resolved.tenantId, officeRecord.id);
    if (writeDenied) return writeDenied;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeCustomRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const permError = validateRolePermissionKeys(parsedBody.data.permissions, "office");
    if (permError) return permError;

    const existing = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const cleanLower = parsedBody.data.name.trim().toLowerCase();
    const cleanKey = parsedBody.data.key.trim().toLowerCase();
    const details: Array<{ field: string; message: string }> = [];

    if (existing.some((r) => r.name.trim().toLowerCase() === cleanLower)) {
      details.push({
        field: "name",
        message: `An office role named "${parsedBody.data.name.trim()}" already exists in this workspace.`,
      });
    }
    if (existing.some((r) => (r.key ?? "").trim().toLowerCase() === cleanKey)) {
      details.push({
        field: "key",
        message: `An office role with key "${cleanKey}" already exists in this workspace.`,
      });
    }
    if (details.length > 0) {
      return errorResponse(409, "CONFLICT", details[0].message, details);
    }

    const created = db.createOfficeRole({
      key: cleanKey,
      name: parsedBody.data.name,
      tenantId: officeRecord.tenantId,
      officeId: officeRecord.id,
      permissions: parsedBody.data.permissions,
    });
    notifyMockDbChanged();
    return HttpResponse.json(toOfficeRoleDto(created), { status: 201 });
  }),

  http.patch(ROLE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const writeDenied = requireOfficeRoleWriteAllowed(db, resolved.tenantId, officeRecord.id);
    if (writeDenied) return writeDenied;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const target = roles.find((r) => r.id === roleIdRes.id);
    if (!target) return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
    if (target.isSystem) {
      return errorResponse(409, "ROLE_BUILT_IN", `System role "${target.name}" is read-only.`);
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateCustomRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.permissions !== undefined) {
      const permError = validateRolePermissionKeys(parsedBody.data.permissions, "office");
      if (permError) return permError;
    }

    if (parsedBody.data.name !== undefined) {
      const nextTrimmed = parsedBody.data.name.trim();
      const nextLower = nextTrimmed.toLowerCase();
      if (roles.some((r) => r.id !== target.id && r.name.trim().toLowerCase() === nextLower)) {
        const msg = `Another office role named "${nextTrimmed}" already exists.`;
        return errorResponse(409, "CONFLICT", msg, [{ field: "name", message: msg }]);
      }
    }

    const updated = db.updateOfficeRole(target.id, {
      name: parsedBody.data.name,
      permissions: parsedBody.data.permissions,
    });
    notifyMockDbChanged();
    return HttpResponse.json(toOfficeRoleDto(updated));
  }),

  http.delete(ROLE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const writeDenied = requireOfficeRoleWriteAllowed(db, resolved.tenantId, officeRecord.id);
    if (writeDenied) return writeDenied;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const target = db
      .getOfficeRoles(officeRecord.id, officeRecord.tenantId)
      .find((r) => r.id === roleIdRes.id);
    if (!target) return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
    if (target.isSystem) {
      return errorResponse(409, "ROLE_BUILT_IN", `System role "${target.name}" cannot be deleted.`);
    }

    const assignedStaff = db.data.officeStaff.filter(
      (s) =>
        s.officeId === officeRecord.id &&
        s.status.toLowerCase() !== "revoked" &&
        (s.officeRole.trim().toLowerCase() === target.name.trim().toLowerCase() ||
          (s.customRoleIds ?? []).includes(target.id))
    );
    if (assignedStaff.length > 0) {
      return errorResponse(
        409,
        "ROLE_IN_USE",
        `Role "${target.name}" is currently assigned to ${assignedStaff.length} staff member(s).`
      );
    }

    db.deleteOfficeRole(target.id);
    notifyMockDbChanged();
    return HttpResponse.json({ deleted: true as const });
  }),

  http.get(MEMBERS_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    if (currentMockControls().empty) {
      return HttpResponse.json([]);
    }

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const tenantMembers = db.data.tenantMembers.filter((m) => m.tenantId === officeRecord.tenantId);
    const assignments = db.data.officeStaff
      .filter((s) => s.officeId === officeRecord.id && s.status.toLowerCase() !== "revoked")
      .map((s) => buildOfficeAssignmentDto(db, officeRecord, s, roles, tenantMembers));

    return HttpResponse.json(assignments);
  }),

  http.post(MEMBERS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AssignOfficeMemberRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const { roleId } = parsedBody.data;
    const role = roleId ? roles.find((r) => r.id === roleId) : null;
    if (role === undefined) return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
    if (isOwnerRole(role ?? undefined)) return ownerRoleAssignmentRefusal();

    const tenantMembers = db.data.tenantMembers.filter((m) => m.tenantId === officeRecord.tenantId);
    const tenantMember = parsedBody.data.membershipId
      ? tenantMembers.find((m) => m.id === parsedBody.data.membershipId)
      : tenantMembers.find((m) => {
          const u = db.data.users.find((user) => user.id === m.userId);
          return u?.email.toLowerCase() === parsedBody.data.email?.toLowerCase();
        });
    const targetUser = tenantMember
      ? db.data.users.find((u) => u.id === tenantMember.userId)
      : undefined;
    if (!tenantMember || !targetUser || targetUser.platformRole === "Platform Owner") {
      return errorResponse(
        404,
        "MEMBER_NOT_FOUND",
        "Member was not found among eligible members of this tenant."
      );
    }

    const existingAssignment = db.data.officeStaff.find(
      (s) => s.officeId === officeRecord.id && s.userId === tenantMember.userId
    );
    if (existingAssignment && isOfficeOwnerStaff(existingAssignment)) return officeOwnerProtectedRefusal();
    if (existingAssignment && existingAssignment.status.toLowerCase() !== "revoked") {
      return errorResponse(
        409,
        "MEMBER_ALREADY_ASSIGNED",
        "This member is already assigned to the office."
      );
    }

    let staffRecord;
    if (existingAssignment) {
      existingAssignment.officeRole = role?.name ?? "";
      existingAssignment.status = "Active";
      db.save();
      staffRecord = existingAssignment;
    } else {
      const added = db.addOfficeStaff(officeRecord.id, {
        userId: tenantMember.userId,
        officeRole: role?.name,
      });
      staffRecord = db.data.officeStaff.find((s) => s.id === added.id)!;
      // The store defaults an empty role; no role means no role.
      if (!role) staffRecord.officeRole = "";
    }

    notifyMockDbChanged();
    return HttpResponse.json(
      buildOfficeAssignmentDto(db, officeRecord, staffRecord, roles, tenantMembers),
      { status: 201 }
    );
  }),

  http.patch(MEMBER_ASSIGNMENT_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const assignmentRes = parseUuidParam(params.assignmentId, "assignmentId", "assignment id");
    if ("response" in assignmentRes) return assignmentRes.response;

    const staffRecord = db.data.officeStaff.find(
      (s) => s.officeId === officeRecord.id && s.id === assignmentRes.id
    );
    if (!staffRecord) {
      return errorResponse(404, "ASSIGNMENT_NOT_FOUND", "Office assignment not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeAssignmentRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);
    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const ownerRefusal = refuseOwnerChange(staffRecord, parsedBody.data); // before any write
    if (ownerRefusal) return ownerRefusal;
    if (parsedBody.data.roleId !== undefined) {
      const role = parsedBody.data.roleId
        ? roles.find((r) => r.id === parsedBody.data.roleId)
        : null;
      if (role === undefined) return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
      if (isOwnerRole(role ?? undefined)) return ownerRoleAssignmentRefusal();
      staffRecord.officeRole = role?.name ?? "";
    }
    if (parsedBody.data.status !== undefined) {
      staffRecord.status = parsedBody.data.status === "revoked" ? "Revoked" : "Active";
    }
    db.save();
    notifyMockDbChanged();

    const tenantMembers = db.data.tenantMembers.filter((m) => m.tenantId === officeRecord.tenantId);
    return HttpResponse.json(
      buildOfficeAssignmentDto(db, officeRecord, staffRecord, roles, tenantMembers)
    );
  }),

  http.post(MEMBER_CUSTOM_ROLES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const assignmentRes = parseUuidParam(params.assignmentId, "assignmentId", "assignment id");
    if ("response" in assignmentRes) return assignmentRes.response;

    const staffRecord = db.data.officeStaff.find(
      (s) => s.officeId === officeRecord.id && s.id === assignmentRes.id
    );
    if (!staffRecord) {
      return errorResponse(404, "ASSIGNMENT_NOT_FOUND", "Office assignment not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AssignCustomRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const role = roles.find((r) => r.id === parsedBody.data.roleId);
    if (!role) return errorResponse(404, "ROLE_NOT_FOUND", "Office role not found");
    if (role.isSystem) {
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        "Only custom office roles can be attached as additional roles.",
        [{ field: "roleId", message: "Select a custom office role" }]
      );
    }

    const currentIds = staffRecord.customRoleIds ?? [];
    if (!currentIds.includes(role.id)) {
      staffRecord.customRoleIds = [...currentIds, role.id];
      db.save();
      notifyMockDbChanged();
    }

    return HttpResponse.json({
      assignmentId: staffRecord.id,
      customRoles: buildAssignmentCustomRoles(roles, staffRecord.customRoleIds),
    });
  }),

  http.delete(MEMBER_CUSTOM_ROLE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeRecord } = resolved;

    const assignmentRes = parseUuidParam(params.assignmentId, "assignmentId", "assignment id");
    if ("response" in assignmentRes) return assignmentRes.response;
    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const staffRecord = db.data.officeStaff.find(
      (s) => s.officeId === officeRecord.id && s.id === assignmentRes.id
    );
    if (!staffRecord) {
      return errorResponse(404, "ASSIGNMENT_NOT_FOUND", "Office assignment not found");
    }

    const roles = db.getOfficeRoles(officeRecord.id, officeRecord.tenantId);
    const currentIds = staffRecord.customRoleIds ?? [];
    if (currentIds.includes(roleIdRes.id)) {
      staffRecord.customRoleIds = currentIds.filter((id) => id !== roleIdRes.id);
      db.save();
      notifyMockDbChanged();
    }

    return HttpResponse.json({
      assignmentId: staffRecord.id,
      customRoles: buildAssignmentCustomRoles(roles, staffRecord.customRoleIds),
    });
  }),
];
