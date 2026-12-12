import { HttpResponse, http } from "msw";
import {
  CreateTenantRoleRequestSchema,
  TENANT_ROLE_ERROR_CODES as CODES,
  TenantRoleScopeSchema,
  UpdateTenantRoleRequestSchema,
  UuidV7Schema,
  type TenantStudioRoleDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { ROLE_COLOR_PALETTE } from "@/lib/role-colors";
import type { TenantStudioRole } from "@/lib/types";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toIsoTimestamp } from "../mappers";
import { parseJsonBody } from "../office-state";
import { knownPermissions } from "../permission-catalog-data";

const ROLES_PATH = "*/api/v1/tenants/:tenantId/roles";
const ROLE_PATH = "*/api/v1/tenants/:tenantId/roles/:roleId";

function toTenantStudioRoleDto(role: TenantStudioRole): TenantStudioRoleDto {
  return {
    id: role.id,
    tenantId: role.tenantId,
    officeId: role.officeId,
    scopeType: TenantRoleScopeSchema.parse(role.scopeType),
    key: role.key,
    name: role.name,
    color: role.color,
    isSystem: role.isSystem,
    permissions: knownPermissions(role.permissions),
    createdAt: toIsoTimestamp(role.createdAt),
  };
}

function resolveTenant(db: DataStore, rawTenantId: unknown) {
  const parsedId = UuidV7Schema.safeParse(rawTenantId);
  if (!parsedId.success) {
    return {
      response: errorResponse(422, CODES.validationError, "Invalid tenant id", [
        { field: "tenantId", message: "Expected a UUIDv7 tenant id" },
      ]),
    };
  }
  const tenant = db.getTenantById(parsedId.data);
  if (!tenant) {
    return {
      response: errorResponse(404, CODES.tenantNotFound, "Tenant not found"),
    };
  }
  return { tenantId: tenant.id };
}

function isRoleInUse(db: DataStore, tenantId: string, roleName: string): boolean {
  const normalized = roleName.trim().toLowerCase();
  const members = db.getTenantMembers(tenantId);
  if (members.some((m) => m.tenantRole.trim().toLowerCase() === normalized)) {
    return true;
  }
  const offices = db.getOfficesByTenant(tenantId);
  return offices.some((office) =>
    db.getOfficeStaff(office.id).some((s) => s.officeRole.trim().toLowerCase() === normalized)
  );
}

export const tenantRoleHandlers = [
  http.get(ROLES_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const offices = db.getOfficesByTenant(resolved.tenantId).map((office) => ({
      id: office.id,
      name: office.name,
      slug: office.slug,
    }));

    if (currentMockControls().empty) {
      return HttpResponse.json({ roles: [], offices });
    }

    const roles = db.getTenantStudioRoles(resolved.tenantId).map(toTenantStudioRoleDto);
    return HttpResponse.json({ roles, offices });
  }),

  http.post(ROLES_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateTenantRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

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
      return errorResponse(404, CODES.officeNotFound, "Selected office was not found for this tenant.");
    }
    if (details.length > 0) {
      return errorResponse(422, CODES.validationError, details[0].message, details);
    }

    const created = db.createTenantStudioRole(resolved.tenantId, {
      name: parsedBody.data.name,
      key: cleanKey,
      color: parsedBody.data.color ?? ROLE_COLOR_PALETTE[0],
      scopeType: parsedBody.data.scopeType,
      officeId: parsedBody.data.scopeType === "office" ? parsedBody.data.officeId ?? null : null,
      permissions: parsedBody.data.permissions,
    });
    notifyMockDbChanged();
    return HttpResponse.json(toTenantStudioRoleDto(created), { status: 201 });
  }),

  http.patch(ROLE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const parsedRoleId = UuidV7Schema.safeParse(params.roleId);
    if (!parsedRoleId.success) {
      return errorResponse(422, CODES.validationError, "Invalid role id", [
        { field: "roleId", message: "Expected a UUIDv7 role id" },
      ]);
    }

    const existingList = db.getTenantStudioRoles(resolved.tenantId);
    const target = existingList.find((r) => r.id === parsedRoleId.data);
    if (!target) {
      return errorResponse(404, CODES.roleNotFound, "Role not found");
    }
    if (target.isSystem) {
      return errorResponse(409, CODES.roleBuiltIn, "System preset roles are read-only.");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateTenantRoleRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.name !== undefined) {
      const nextLower = parsedBody.data.name.trim().toLowerCase();
      if (existingList.some((r) => r.id !== target.id && r.name.trim().toLowerCase() === nextLower)) {
        return errorResponse(
          422,
          CODES.validationError,
          `A role named "${parsedBody.data.name}" already exists.`,
          [{ field: "name", message: `A role named "${parsedBody.data.name}" already exists.` }]
        );
      }
    }

    const oldName = target.name;
    const updated = db.updateTenantStudioRole(resolved.tenantId, target.id, {
      name: parsedBody.data.name,
      color: parsedBody.data.color,
      permissions: parsedBody.data.permissions,
    });
    if (!updated) {
      return errorResponse(404, CODES.roleNotFound, "Role not found");
    }

    // Keep office staff role assignments in sync when an in-use role is renamed.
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
    return HttpResponse.json(toTenantStudioRoleDto(updated));
  }),

  http.delete(ROLE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params.tenantId);
    if ("response" in resolved) return resolved.response;

    const parsedRoleId = UuidV7Schema.safeParse(params.roleId);
    if (!parsedRoleId.success) {
      return errorResponse(422, CODES.validationError, "Invalid role id", [
        { field: "roleId", message: "Expected a UUIDv7 role id" },
      ]);
    }

    const target = db.getTenantStudioRoles(resolved.tenantId).find((r) => r.id === parsedRoleId.data);
    if (!target) {
      return errorResponse(404, CODES.roleNotFound, "Role not found");
    }
    if (target.isSystem) {
      return errorResponse(409, CODES.roleBuiltIn, "System preset roles cannot be deleted.");
    }
    if (isRoleInUse(db, resolved.tenantId, target.name)) {
      return errorResponse(
        409,
        CODES.roleInUse,
        `Role "${target.name}" is currently assigned to one or more members.`
      );
    }

    db.deleteTenantStudioRole(resolved.tenantId, target.id);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),
];
