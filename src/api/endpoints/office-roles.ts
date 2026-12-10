import {
  OfficeRoleDtoSchema,
  OfficeRolesStudioDtoSchema,
  OfficeRoleStaffMemberDtoSchema,
  type AssignOfficeRoleMemberRequest,
  type CreateOfficeRoleRequest,
  type UpdateOfficeRoleMemberRequest,
  type UpdateOfficeRoleRequest,
} from "@/contracts";
import { apiFetch } from "../client";

export const officeRolesApi = {
  list(officeId: string, signal?: AbortSignal) {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/roles`, {
      schema: OfficeRolesStudioDtoSchema,
      signal,
    });
  },
  create(officeId: string, body: CreateOfficeRoleRequest) {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/roles`, {
      method: "POST",
      body,
      schema: OfficeRoleDtoSchema,
    });
  },
  update(officeId: string, roleId: string, body: UpdateOfficeRoleRequest) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "PATCH",
        body,
        schema: OfficeRoleDtoSchema,
      }
    );
  },
  duplicate(officeId: string, roleId: string) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/roles/${encodeURIComponent(roleId)}/duplicate`,
      {
        method: "POST",
        schema: OfficeRoleDtoSchema,
      }
    );
  },
  reset(officeId: string, roleId: string) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/roles/${encodeURIComponent(roleId)}/reset`,
      {
        method: "POST",
        schema: OfficeRoleDtoSchema,
      }
    );
  },
  delete(officeId: string, roleId: string) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "DELETE",
        schema: null,
      }
    );
  },
  assignMember(officeId: string, body: AssignOfficeRoleMemberRequest) {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/roles/members`, {
      method: "POST",
      body,
      schema: OfficeRoleStaffMemberDtoSchema,
    });
  },
  updateMemberRole(officeId: string, userId: string, body: UpdateOfficeRoleMemberRequest) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/roles/members/${encodeURIComponent(userId)}`,
      {
        method: "PATCH",
        body,
        schema: OfficeRoleStaffMemberDtoSchema,
      }
    );
  },
  removeMember(officeId: string, userId: string) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/roles/members/${encodeURIComponent(userId)}`,
      {
        method: "DELETE",
        schema: null,
      }
    );
  },
};
