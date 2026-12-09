import { HttpResponse, http } from "msw";
import {
  CreatePlatformUserRequestSchema,
  PLATFORM_ACCESS_ERROR_CODES as CODES,
  PlatformUserParamsSchema,
  UpdatePlatformUserRequestSchema,
  type PlatformRoleListResponse,
  type PlatformUserDto,
  type PlatformUserListResponse,
  type PlatformUserStatus,
} from "@/contracts";
import type { UserWithCounts } from "@/lib/types";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toIsoTimestamp } from "../mappers";
import { parseJsonBody } from "../office-state";

const USERS_PATH = "*/api/v1/super-admin/platform-users";
const USER_PATH = "*/api/v1/super-admin/platform-users/:userId";
const ROLES_PATH = "*/api/v1/super-admin/platform-roles";

function normalizeUserStatus(status: string | undefined | null): PlatformUserStatus {
  return (status ?? "").toLowerCase() === "suspended" ? "suspended" : "active";
}

function toPlatformUserDto(user: UserWithCounts): PlatformUserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    platformRole: user.platformRole,
    mfaEnrolled: true,
    status: normalizeUserStatus(user.status),
    tenantCount: user.tenantCount,
    createdAt: toIsoTimestamp(user.createdAt),
  };
}

function isOwnerRole(role: string): boolean {
  return role === "Platform Owner";
}

function isAdminRole(role: string): boolean {
  return role === "Platform Owner" || role === "Platform Admin";
}

function checkLastAdminInvariant(params: {
  users: ReadonlyArray<{ id: string; platformRole: string; status: string }>;
  targetId: string;
  targetCurrentRole: string;
  targetCurrentStatus: PlatformUserStatus;
  nextRole: string | null;
  nextStatus: PlatformUserStatus | null;
}): string | null {
  const { users, targetId, targetCurrentRole, targetCurrentStatus, nextRole, nextStatus } = params;
  const wasActiveOwner = targetCurrentStatus === "active" && isOwnerRole(targetCurrentRole);
  const wasActiveAdmin = targetCurrentStatus === "active" && isAdminRole(targetCurrentRole);

  let activeOwnersAfter = 0;
  let activeAdminsAfter = 0;

  for (const user of users) {
    if (user.id === targetId) {
      if (nextRole !== null && nextStatus === "active") {
        if (isOwnerRole(nextRole)) activeOwnersAfter += 1;
        if (isAdminRole(nextRole)) activeAdminsAfter += 1;
      }
      continue;
    }
    const status = normalizeUserStatus(user.status);
    if (status !== "active") continue;
    if (isOwnerRole(user.platformRole)) activeOwnersAfter += 1;
    if (isAdminRole(user.platformRole)) activeAdminsAfter += 1;
  }

  if (wasActiveOwner && activeOwnersAfter === 0) {
    return "Cannot remove, suspend, or demote the last active Platform Owner";
  }
  if (wasActiveAdmin && activeAdminsAfter === 0) {
    return "Cannot remove, suspend, or demote the last active platform administrator";
  }
  return null;
}

/**
 * Super Admin → Platform Access.
 * Permissions: `platform:access:read` / `platform:access:manage` (enforced in #3).
 */
export const platformAccessHandlers = [
  http.get(USERS_PATH, () => {
    const db = getMockDb();
    const body: PlatformUserListResponse = currentMockControls().empty
      ? []
      : db.getPlatformUsers().map(toPlatformUserDto);
    return HttpResponse.json(body);
  }),

  http.get(ROLES_PATH, () => {
    const db = getMockDb();
    const body: PlatformRoleListResponse = currentMockControls().empty
      ? []
      : db.getRoles("platform").map((role) => ({
          id: role.id,
          name: role.name,
          description: role.description,
          permissions: [...role.permissions],
        }));
    return HttpResponse.json(body);
  }),

  http.post(USERS_PATH, async ({ request }) => {
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreatePlatformUserRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const db = getMockDb();
    const { name, email, platformRole } = parsedBody.data;

    const validRole = db.getRoles("platform").some((r) => r.name === platformRole);
    if (!validRole) {
      return errorResponse(422, CODES.validationError, `Unknown platform role "${platformRole}"`, [
        { field: "platformRole", message: `Role "${platformRole}" does not exist` },
      ]);
    }

    const emailTaken = db.data.users.some((u) => u.email.toLowerCase() === email.toLowerCase());
    if (emailTaken) {
      return errorResponse(
        409,
        CODES.emailAlreadyRegistered,
        "A user with this email address already exists",
        [{ field: "email", message: "Email address is already registered" }]
      );
    }

    const created = db.createPlatformUser({ name, email, platformRole });
    notifyMockDbChanged();
    const withCounts = db.getPlatformUsers().find((u) => u.id === created.id);
    return HttpResponse.json(
      toPlatformUserDto(withCounts ?? { ...created, tenantCount: 0 }),
      { status: 201 }
    );
  }),

  http.patch(USER_PATH, async ({ params, request }) => {
    const parsedParams = PlatformUserParamsSchema.safeParse({ userId: params.userId });
    if (!parsedParams.success) {
      return validationErrorResponse(parsedParams.error, "Invalid user id");
    }

    const db = getMockDb();
    const userId = parsedParams.data.userId.toLowerCase();
    const existing = db.data.users.find((u) => u.id.toLowerCase() === userId);
    if (!existing) {
      return errorResponse(404, CODES.userNotFound, "Platform user not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdatePlatformUserRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { name, platformRole, status } = parsedBody.data;
    if (platformRole !== undefined) {
      const validRole = db.getRoles("platform").some((r) => r.name === platformRole);
      if (!validRole) {
        return errorResponse(
          422,
          CODES.validationError,
          `Unknown platform role "${platformRole}"`,
          [{ field: "platformRole", message: `Role "${platformRole}" does not exist` }]
        );
      }
    }

    const currentStatus = normalizeUserStatus(existing.status);
    const nextRole = platformRole ?? existing.platformRole;
    const nextStatus = status ?? currentStatus;

    const lastAdminError = checkLastAdminInvariant({
      users: db.data.users,
      targetId: existing.id,
      targetCurrentRole: existing.platformRole,
      targetCurrentStatus: currentStatus,
      nextRole,
      nextStatus,
    });
    if (lastAdminError) {
      return errorResponse(409, CODES.lastPlatformAdmin, lastAdminError, [
        {
          field: platformRole !== undefined && platformRole !== existing.platformRole ? "platformRole" : "status",
          message: lastAdminError,
        },
      ]);
    }

    if (platformRole === "Platform Owner") {
      const isTenantAdmin = db.data.tenantMembers.some(
        (tm) => tm.userId === existing.id && tm.tenantRole === "Tenant Admin"
      );
      if (isTenantAdmin) {
        const message = `"${existing.name}" is currently a Tenant Admin and cannot be assigned the Platform Owner role`;
        return errorResponse(409, CODES.roleConflict, message, [
          { field: "platformRole", message },
        ]);
      }
    }

    db.updatePlatformUser(existing.id, {
      ...(name !== undefined ? { name } : {}),
      ...(platformRole !== undefined ? { platformRole } : {}),
      ...(status !== undefined ? { status: status === "active" ? "Active" : "Suspended" } : {}),
    });

    if (db.data.currentUser.id === existing.id) {
      if (name !== undefined) {
        db.data.currentUser.name = name;
        db.data.currentUser.avatar = name.trim().charAt(0).toUpperCase();
      }
      if (platformRole !== undefined) {
        db.data.currentUser.platformRole = platformRole;
      }
      db.save();
    }

    notifyMockDbChanged();
    const updated = db.getPlatformUsers().find((u) => u.id === existing.id)!;
    return HttpResponse.json(toPlatformUserDto(updated));
  }),

  http.delete(USER_PATH, ({ params }) => {
    const parsedParams = PlatformUserParamsSchema.safeParse({ userId: params.userId });
    if (!parsedParams.success) {
      return validationErrorResponse(parsedParams.error, "Invalid user id");
    }

    const db = getMockDb();
    const userId = parsedParams.data.userId.toLowerCase();
    const existing = db.data.users.find((u) => u.id.toLowerCase() === userId);
    if (!existing) {
      return errorResponse(404, CODES.userNotFound, "Platform user not found");
    }

    const lastAdminError = checkLastAdminInvariant({
      users: db.data.users,
      targetId: existing.id,
      targetCurrentRole: existing.platformRole,
      targetCurrentStatus: normalizeUserStatus(existing.status),
      nextRole: null,
      nextStatus: null,
    });
    if (lastAdminError) {
      return errorResponse(409, CODES.lastPlatformAdmin, lastAdminError);
    }

    db.data.users = db.data.users.filter((u) => u.id !== existing.id);
    db.data.tenantMembers = db.data.tenantMembers.filter((tm) => tm.userId !== existing.id);
    db.data.officeStaff = db.data.officeStaff.filter((os) => os.userId !== existing.id);
    db.data.departmentMembers = db.data.departmentMembers.filter((dm) => dm.userId !== existing.id);
    db.addAuditLog(
      db.data.currentUser.name,
      "DELETE",
      "Platform User",
      existing.id,
      `Removed platform user "${existing.name}" (${existing.email})`
    );
    db.save();
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),
];
