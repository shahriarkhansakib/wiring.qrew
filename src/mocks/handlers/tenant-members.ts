import { HttpResponse, http } from "msw";
import {
  AddTenantMemberRequestSchema,
  TENANT_WORKSPACE_ERROR_CODES as CODES,
  UpdateTenantMemberRequestSchema,
  UuidV7Schema,
  type TenantAssignableRoleDto,
  type TenantMembersDirectoryDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toTenantMemberDto } from "../mappers";
import { toAttachedRoleDto } from "../office-role-mappers";
import { parseJsonBody } from "../office-state";

function parseUuidParam(rawValue: unknown, field: "tenantId" | "userId", label: string) {
  const parsed = UuidV7Schema.safeParse(rawValue);
  if (!parsed.success) {
    return {
      ok: false as const,
      response: errorResponse(422, CODES.validationError, `Invalid ${label}`, [
        { field, message: `Expected a UUIDv7 ${label}` },
      ]),
    };
  }
  return { ok: true as const, value: parsed.data };
}

function buildAssignableRoles(db: DataStore, tenantId: string): TenantAssignableRoleDto[] {
  const studioRoles = db.getTenantStudioRoles(tenantId);
  const colorByName = new Map(studioRoles.map((r) => [r.name.toLowerCase(), r.color] as const));
  return db.getAssignableTenantRoles(tenantId).map((role) => {
    const resolvedColor = role.color ?? colorByName.get(role.name.toLowerCase()) ?? null;
    return {
      name: role.name,
      color: resolvedColor && /^#[0-9a-f]{6}$/i.test(resolvedColor) ? resolvedColor : null,
      isCustom: role.isCustom,
      scopeType: role.scopeType === "office" ? "office" : "tenant",
    };
  });
}

function isActiveTenantAdmin(member: { tenantRole: string; status?: string | null }): boolean {
  return (
    member.tenantRole.trim().toLowerCase() === "tenant admin" &&
    (member.status ?? "Active").trim().toLowerCase() === "active"
  );
}

function countActiveTenantAdmins(db: DataStore, tenantId: string): number {
  return db.getTenantMembers(tenantId).filter(isActiveTenantAdmin).length;
}

/**
 * Tenant Members (`GET/POST /tenants/{tenantId}/members`, `PATCH/DELETE /tenants/{tenantId}/members/{userId}`).
 * Permissions are documented in `src/contracts/registry/tenant.ts` and not enforced in mock mode (#3).
 */
export const tenantMemberHandlers = [
  http.get("*/api/v1/tenants/:tenantId/members", ({ params }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    const studioRoles = db.getTenantStudioRoles(tenant.id);
    const roleById = new Map(studioRoles.map((r) => [r.id, r] as const));
    const roleByName = new Map(studioRoles.map((r) => [r.name.trim().toLowerCase(), r] as const));
    const members = currentMockControls().empty
      ? []
      : db.getTenantMembers(tenant.id).map((m) => {
          const base = toTenantMemberDto(m, db.data.users);
          const matchedRole = roleByName.get(m.tenantRole.trim().toLowerCase());
          const customRoles = (m.customRoleIds ?? [])
            .map((id) => roleById.get(id))
            .filter((r): r is NonNullable<typeof r> => Boolean(r && !r.isSystem))
            .map(toAttachedRoleDto);
          return {
            ...base,
            ...(matchedRole ? { roleId: matchedRole.id, roleKey: matchedRole.key } : {}),
            customRoles,
          };
        });
    const existingIds = new Set(db.getTenantMembers(tenant.id).map((m) => m.userId));
    const candidateUsers = db
      .getPlatformUsers()
      .filter((u) => !existingIds.has(u.id))
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        platformRole: u.platformRole,
      }));

    const body: TenantMembersDirectoryDto = {
      members,
      assignableRoles: buildAssignableRoles(db, tenant.id),
      candidateUsers,
    };

    return HttpResponse.json(body);
  }),

  http.post("*/api/v1/tenants/:tenantId/members", async ({ params, request }) => {
    const parsedId = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedId.ok) return parsedId.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedId.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        CODES.tenantArchived,
        "Suspended tenants cannot add or invite new members."
      );
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AddTenantMemberRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { userId, name, email, tenantRole } = parsedBody.data;
    const assignableRoles = buildAssignableRoles(db, tenant.id);
    const matchedRole = assignableRoles.find(
      (r) => r.name.toLowerCase() === tenantRole.trim().toLowerCase()
    );
    if (!matchedRole) {
      return errorResponse(422, CODES.validationError, `Unknown tenant role "${tenantRole}"`, [
        { field: "tenantRole", message: "Select a valid assignable tenant role" },
      ]);
    }

    let targetUser = userId ? db.data.users.find((u) => u.id === userId) : undefined;
    if (userId && !targetUser) {
      return errorResponse(404, CODES.userNotFound, "Selected platform user not found");
    }
    if (!targetUser && email) {
      targetUser = db.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    }

    if (
      targetUser &&
      db.getTenantMembers(tenant.id).some((m) => m.userId === targetUser.id)
    ) {
      return errorResponse(
        409,
        CODES.memberAlreadyExists,
        `"${targetUser.name}" is already a member of this tenant.`
      );
    }

    if (targetUser?.platformRole === "Platform Owner" && matchedRole.name === "Tenant Admin") {
      return errorResponse(
        409,
        CODES.platformOwnerRestricted,
        `"${targetUser.name}" is a Platform Owner. A Platform Owner cannot be assigned the Tenant Admin role.`,
        [{ field: "tenantRole", message: "Platform Owners cannot be assigned the Tenant Admin role." }]
      );
    }

    const created = db.addTenantMember(tenant.id, {
      userId: targetUser?.id ?? userId,
      name,
      email,
      tenantRole: matchedRole.name,
    });
    notifyMockDbChanged();

    return HttpResponse.json(toTenantMemberDto(created, db.data.users), { status: 201 });
  }),

  http.patch("*/api/v1/tenants/:tenantId/members/:userId", async ({ params, request }) => {
    const parsedTenant = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedTenant.ok) return parsedTenant.response;
    const parsedUser = parseUuidParam(params.userId, "userId", "user id");
    if (!parsedUser.ok) return parsedUser.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedTenant.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        CODES.tenantArchived,
        "Suspended tenants cannot modify member roles."
      );
    }

    const existingMember = db
      .getTenantMembers(tenant.id)
      .find((m) => m.userId === parsedUser.value);
    if (!existingMember) {
      return errorResponse(404, CODES.memberNotFound, "Tenant membership not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateTenantMemberRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const assignableRoles = buildAssignableRoles(db, tenant.id);
    const matchedRole = assignableRoles.find(
      (r) => r.name.toLowerCase() === parsedBody.data.tenantRole.trim().toLowerCase()
    );
    if (!matchedRole) {
      return errorResponse(
        422,
        CODES.validationError,
        `Unknown tenant role "${parsedBody.data.tenantRole}"`,
        [{ field: "tenantRole", message: "Select a valid assignable tenant role" }]
      );
    }

    if (
      isActiveTenantAdmin(existingMember) &&
      matchedRole.name.toLowerCase() !== "tenant admin" &&
      countActiveTenantAdmins(db, tenant.id) <= 1
    ) {
      return errorResponse(
        409,
        CODES.lastTenantAdmin,
        "Cannot demote the last active Tenant Admin. Assign another Tenant Admin first.",
        [{ field: "tenantRole", message: "At least one active Tenant Admin is required." }]
      );
    }

    const user = db.data.users.find((u) => u.id === parsedUser.value);
    if (user?.platformRole === "Platform Owner" && matchedRole.name === "Tenant Admin") {
      return errorResponse(
        409,
        CODES.platformOwnerRestricted,
        `"${user.name}" is a Platform Owner and cannot hold the Tenant Admin role.`,
        [{ field: "tenantRole", message: "Platform Owners cannot be assigned the Tenant Admin role." }]
      );
    }

    db.updateTenantMemberRole(tenant.id, parsedUser.value, matchedRole.name);
    notifyMockDbChanged();

    const updated = db
      .getTenantMembers(tenant.id)
      .find((m) => m.userId === parsedUser.value)!;
    return HttpResponse.json(toTenantMemberDto(updated, db.data.users));
  }),

  http.delete("*/api/v1/tenants/:tenantId/members/:userId", ({ params }) => {
    const parsedTenant = parseUuidParam(params.tenantId, "tenantId", "tenant id");
    if (!parsedTenant.ok) return parsedTenant.response;
    const parsedUser = parseUuidParam(params.userId, "userId", "user id");
    if (!parsedUser.ok) return parsedUser.response;

    const db = getMockDb();
    const tenant = db.getTenantById(parsedTenant.value);
    if (!tenant) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    if (tenant.status.toLowerCase() === "suspended") {
      return errorResponse(
        409,
        CODES.tenantArchived,
        "Suspended tenants cannot remove members."
      );
    }

    const existingMember = db
      .getTenantMembers(tenant.id)
      .find((m) => m.userId === parsedUser.value);
    if (!existingMember) {
      return errorResponse(404, CODES.memberNotFound, "Tenant membership not found");
    }

    if (isActiveTenantAdmin(existingMember) && countActiveTenantAdmins(db, tenant.id) <= 1) {
      return errorResponse(
        409,
        CODES.lastTenantAdmin,
        "Cannot remove the last active Tenant Admin. Assign another Tenant Admin first."
      );
    }

    db.removeTenantMember(tenant.id, parsedUser.value);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),
];
