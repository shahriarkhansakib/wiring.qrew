import { HttpResponse, http } from "msw";
import {
  AssignCustomRoleRequestSchema,
  CreateCustomRoleRequestSchema,
  UpdateCustomRoleRequestSchema,
  UpdateMemberRoleRequestSchema,
  UuidV7Schema,
} from "@/contracts";
import { ROLE_COLOR_PALETTE } from "@/lib/role-colors";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  actsAsTenantOwner,
  buildMemberCustomRoles,
  ownerProtectionRefusal,
  isActiveTenantOwnerMember as isActiveTenantOwner,
  isOwnerRole,
  ownerRoleAssignmentRefusal,
  isTenantRoleInUse as isRoleInUse,
  parseUuidParam,
  resolveTenantRecord as resolveTenant,
  toTenantStudioRoleDto as toRoleDto,
  validateRolePermissionKeys,
} from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

const ROLES_PATH = "*/api/v1/tenants/:tenantId/roles";
const ROLE_PATH = "*/api/v1/tenants/:tenantId/roles/:roleId";
const MEMBER_ROLE_PATH = "*/api/v1/tenants/:tenantId/members/:membershipId/role";
const MEMBER_CUSTOM_ROLES_PATH = "*/api/v1/tenants/:tenantId/members/:membershipId/custom-roles";
const MEMBER_CUSTOM_ROLE_PATH =
  "*/api/v1/tenants/:tenantId/members/:membershipId/custom-roles/:roleId";

export const tenantRoleHandlers = [
  http.get(ROLES_PATH, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    if (currentMockControls().empty) {
      return HttpResponse.json([]);
    }

    const url = new URL(request.url);
    const rawOfficeId = url.searchParams.get("officeId");
    let officeFilter: string | null = null;
    if (rawOfficeId) {
      const parsedOffice = UuidV7Schema.safeParse(rawOfficeId);
      if (!parsedOffice.success) {
        return errorResponse(422, "VALIDATION_ERROR", "Invalid officeId query parameter", [
          { field: "officeId", message: "Expected a UUIDv7 office id" },
        ]);
      }
      officeFilter = parsedOffice.data;
    }

    let roles = db.getTenantStudioRoles(resolved.tenantId);
    if (officeFilter) {
      roles = roles.filter(
        (r) => r.scopeType === "tenant" || r.officeId === null || r.officeId === officeFilter
      );
    }

    return HttpResponse.json(roles.map(toRoleDto));
  }),

  http.post(ROLES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateCustomRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.scopeType === "office" && !parsedBody.data.officeId) {
      return errorResponse(422, "VALIDATION_ERROR", "Office-scoped roles require an officeId", [
        { field: "officeId", message: "Office-scoped roles require an officeId" },
      ]);
    }
    if (parsedBody.data.scopeType === "tenant" && parsedBody.data.officeId) {
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        "Tenant-scoped roles cannot specify an officeId",
        [{ field: "officeId", message: "Tenant-scoped roles cannot specify an officeId" }]
      );
    }

    const permError = validateRolePermissionKeys(
      parsedBody.data.permissions,
      parsedBody.data.scopeType
    );
    if (permError) return permError;

    const existing = db.getTenantStudioRoles(resolved.tenantId);
    const cleanName = parsedBody.data.name.trim().toLowerCase();
    const cleanKey = parsedBody.data.key.trim().toLowerCase();
    const details: Array<{ field: string; message: string }> = [];

    if (existing.some((r) => r.name.trim().toLowerCase() === cleanName)) {
      details.push({
        field: "name",
        message: `A role named "${parsedBody.data.name}" already exists.`,
      });
    }
    if (existing.some((r) => r.key.trim().toLowerCase() === cleanKey)) {
      details.push({ field: "key", message: `A role with key "${cleanKey}" already exists.` });
    }
    if (
      parsedBody.data.scopeType === "office" &&
      parsedBody.data.officeId &&
      !db.getOfficesByTenant(resolved.tenantId).some((o) => o.id === parsedBody.data.officeId)
    ) {
      return errorResponse(404, "OFFICE_NOT_FOUND", "Selected office was not found for this tenant.");
    }
    if (details.length > 0) {
      return errorResponse(409, "CONFLICT", details[0].message, details);
    }

    const created = db.createTenantStudioRole(resolved.tenantId, {
      name: parsedBody.data.name,
      key: cleanKey,
      color: ROLE_COLOR_PALETTE[0],
      scopeType: parsedBody.data.scopeType,
      officeId: parsedBody.data.scopeType === "office" ? parsedBody.data.officeId ?? null : null,
      permissions: parsedBody.data.permissions,
    });
    notifyMockDbChanged();
    return HttpResponse.json(toRoleDto(created), { status: 201 });
  }),

  http.patch(ROLE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const existingList = db.getTenantStudioRoles(resolved.tenantId);
    const target = existingList.find((r) => r.id === roleIdRes.id);
    if (!target) {
      return errorResponse(404, "ROLE_NOT_FOUND", "Role not found");
    }
    if (target.isSystem) {
      return errorResponse(409, "ROLE_BUILT_IN", "System preset roles are read-only.");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateCustomRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.permissions !== undefined) {
      const permError = validateRolePermissionKeys(
        parsedBody.data.permissions,
        target.scopeType === "office" ? "office" : "tenant"
      );
      if (permError) return permError;
    }

    if (parsedBody.data.name !== undefined) {
      const nextLower = parsedBody.data.name.trim().toLowerCase();
      if (existingList.some((r) => r.id !== target.id && r.name.trim().toLowerCase() === nextLower)) {
        return errorResponse(
          409,
          "CONFLICT",
          `A role named "${parsedBody.data.name}" already exists.`,
          [{ field: "name", message: `A role named "${parsedBody.data.name}" already exists.` }]
        );
      }
    }

    const oldName = target.name;
    const updated = db.updateTenantStudioRole(resolved.tenantId, target.id, {
      name: parsedBody.data.name,
      permissions: parsedBody.data.permissions,
    });
    if (!updated) {
      return errorResponse(404, "ROLE_NOT_FOUND", "Role not found");
    }

    if (oldName !== updated.name) {
      for (const office of db.getOfficesByTenant(resolved.tenantId)) {
        for (const staff of db.getOfficeStaff(office.id)) {
          if (staff.officeRole === oldName) {
            db.updateOfficeStaffRole(office.id, staff.userId, updated.name);
          }
        }
      }
    }

    notifyMockDbChanged();
    return HttpResponse.json(toRoleDto(updated));
  }),

  http.delete(ROLE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const target = db.getTenantStudioRoles(resolved.tenantId).find((r) => r.id === roleIdRes.id);
    if (!target) {
      return errorResponse(404, "ROLE_NOT_FOUND", "Role not found");
    }
    if (target.isSystem) {
      return errorResponse(409, "ROLE_BUILT_IN", "System preset roles cannot be deleted.");
    }
    if (isRoleInUse(db, resolved.tenantId, target)) {
      return errorResponse(
        409,
        "ROLE_IN_USE",
        `Role "${target.name}" is currently assigned to one or more members.`
      );
    }

    db.deleteTenantStudioRole(resolved.tenantId, target.id);
    notifyMockDbChanged();
    return HttpResponse.json({ deleted: true as const });
  }),

  http.patch(MEMBER_ROLE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const membershipRes = parseUuidParam(params.membershipId, "membershipId", "membership id");
    if ("response" in membershipRes) return membershipRes.response;

    const membership = db.data.tenantMembers.find(
      (m) => m.tenantId === resolved.tenantId && m.id === membershipRes.id
    );
    if (!membership) {
      return errorResponse(404, "MEMBER_NOT_FOUND", "Tenant membership not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateMemberRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { roleId } = parsedBody.data;
    const role = roleId
      ? db
          .getTenantStudioRoles(resolved.tenantId)
          .find((r) => r.id === roleId && r.scopeType === "tenant")
      : null;
    if (role === undefined) {
      return errorResponse(404, "ROLE_NOT_FOUND", "Tenant role not found");
    }
    if (isOwnerRole(role ?? undefined)) return ownerRoleAssignmentRefusal();

    const activeOwners = db.data.tenantMembers.filter(
      (m) => m.tenantId === resolved.tenantId && isActiveTenantOwner(m)
    ).length;
    if (membership.tenantRole === "Tenant Owner" && !actsAsTenantOwner(db, resolved.tenantId)) {
      return ownerProtectionRefusal();
    }
    if (isActiveTenantOwner(membership) && activeOwners <= 1) {
      return errorResponse(
        409,
        "LAST_OWNER_PROTECTED",
        "Tenant must retain at least one active Tenant Owner"
      );
    }

    db.updateTenantMemberRole(resolved.tenantId, membership.userId, role?.name ?? "");
    notifyMockDbChanged();
    return HttpResponse.json({
      id: membership.id,
      roleId: role?.id ?? null,
      roleKey: role?.key ?? null,
    });
  }),

  http.post(MEMBER_CUSTOM_ROLES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const membershipRes = parseUuidParam(params.membershipId, "membershipId", "membership id");
    if ("response" in membershipRes) return membershipRes.response;

    const membership = db.data.tenantMembers.find(
      (m) => m.tenantId === resolved.tenantId && m.id === membershipRes.id
    );
    if (!membership) {
      return errorResponse(404, "MEMBER_NOT_FOUND", "Tenant membership not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AssignCustomRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const role = db
      .getTenantStudioRoles(resolved.tenantId)
      .find((r) => r.id === parsedBody.data.roleId);
    if (!role) {
      return errorResponse(404, "ROLE_NOT_FOUND", "Role not found");
    }
    if (role.isSystem || role.scopeType !== "tenant") {
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        "Only custom tenant-scoped roles can be attached as additional member roles.",
        [{ field: "roleId", message: "Select a custom tenant-scoped role" }]
      );
    }

    const currentIds = membership.customRoleIds ?? [];
    if (!currentIds.includes(role.id)) {
      membership.customRoleIds = [...currentIds, role.id];
      db.save();
      notifyMockDbChanged();
    }

    return HttpResponse.json({
      membershipId: membership.id,
      customRoles: buildMemberCustomRoles(db, resolved.tenantId, membership.customRoleIds),
    });
  }),

  http.delete(MEMBER_CUSTOM_ROLE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const membershipRes = parseUuidParam(params.membershipId, "membershipId", "membership id");
    if ("response" in membershipRes) return membershipRes.response;
    const roleIdRes = parseUuidParam(params.roleId, "roleId", "role id");
    if ("response" in roleIdRes) return roleIdRes.response;

    const membership = db.data.tenantMembers.find(
      (m) => m.tenantId === resolved.tenantId && m.id === membershipRes.id
    );
    if (!membership) {
      return errorResponse(404, "MEMBER_NOT_FOUND", "Tenant membership not found");
    }

    const currentIds = membership.customRoleIds ?? [];
    if (currentIds.includes(roleIdRes.id)) {
      membership.customRoleIds = currentIds.filter((id) => id !== roleIdRes.id);
      db.save();
      notifyMockDbChanged();
    }

    return HttpResponse.json({
      membershipId: membership.id,
      customRoles: buildMemberCustomRoles(db, resolved.tenantId, membership.customRoleIds),
    });
  }),
];
