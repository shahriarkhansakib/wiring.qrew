import {
  PlatformRoleListResponseSchema,
  PlatformUserDtoSchema,
  PlatformUserListResponseSchema,
  type CreatePlatformUserRequest,
  type PlatformRoleListResponse,
  type PlatformUserDto,
  type PlatformUserListResponse,
  type UpdatePlatformUserRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const USERS_PATH = "/super-admin/platform-users";
const ROLES_PATH = "/super-admin/platform-roles";

function userPath(userId: string): string {
  return `${USERS_PATH}/${encodeURIComponent(userId)}`;
}

/** Super Admin → Platform Access. Permissions: `platform:access:read` / `platform:access:manage`. */
export const platformAccessApi = {
  /** GET /api/v1/super-admin/platform-users */
  listUsers(signal?: AbortSignal): Promise<PlatformUserListResponse> {
    return apiFetch(USERS_PATH, {
      schema: PlatformUserListResponseSchema,
      signal,
    });
  },

  /** GET /api/v1/super-admin/platform-roles */
  listRoles(signal?: AbortSignal): Promise<PlatformRoleListResponse> {
    return apiFetch(ROLES_PATH, {
      schema: PlatformRoleListResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/super-admin/platform-users */
  createUser(body: CreatePlatformUserRequest): Promise<PlatformUserDto> {
    return apiFetch(USERS_PATH, {
      method: "POST",
      body,
      schema: PlatformUserDtoSchema,
    });
  },

  /** PATCH /api/v1/super-admin/platform-users/{userId} */
  updateUser(userId: string, body: UpdatePlatformUserRequest): Promise<PlatformUserDto> {
    return apiFetch(userPath(userId), {
      method: "PATCH",
      body,
      schema: PlatformUserDtoSchema,
    });
  },

  /** DELETE /api/v1/super-admin/platform-users/{userId} */
  deleteUser(userId: string): Promise<void> {
    return apiFetch(userPath(userId), {
      method: "DELETE",
      schema: null,
    });
  },
};
