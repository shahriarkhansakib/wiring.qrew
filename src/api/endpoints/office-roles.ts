import { z } from "zod";
import {
  AttachedRoleDtoSchema,
  OfficeAssignmentDtoSchema,
  RoleDtoSchema,
  UuidV7Schema,
  type AssignCustomRoleRequest,
  type AssignOfficeMemberRequest,
  type CreateOfficeCustomRoleRequest,
  type UpdateCustomRoleRequest,
  type UpdateOfficeAssignmentRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const DeletedRoleResponseSchema = z.object({ deleted: z.literal(true) });
const OfficeAssignmentCustomRolesResponseSchema = z.object({
  assignmentId: UuidV7Schema,
  customRoles: z.array(AttachedRoleDtoSchema),
});

function officeBase(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`;
}

export const officeRolesApi = {
  list(tenantId: string, officeId: string, signal?: AbortSignal) {
    return apiFetch(`${officeBase(tenantId, officeId)}/roles`, {
      schema: z.array(RoleDtoSchema),
      signal,
    });
  },
  create(tenantId: string, officeId: string, body: CreateOfficeCustomRoleRequest) {
    return apiFetch(`${officeBase(tenantId, officeId)}/roles`, {
      method: "POST",
      body,
      schema: RoleDtoSchema,
    });
  },
  update(tenantId: string, officeId: string, roleId: string, body: UpdateCustomRoleRequest) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "PATCH",
        body,
        schema: RoleDtoSchema,
      }
    );
  },
  delete(tenantId: string, officeId: string, roleId: string) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "DELETE",
        schema: DeletedRoleResponseSchema,
      }
    );
  },
  listMembers(tenantId: string, officeId: string, signal?: AbortSignal) {
    return apiFetch(`${officeBase(tenantId, officeId)}/members`, {
      schema: z.array(OfficeAssignmentDtoSchema),
      signal,
    });
  },
  assignMember(tenantId: string, officeId: string, body: AssignOfficeMemberRequest) {
    return apiFetch(`${officeBase(tenantId, officeId)}/members`, {
      method: "POST",
      body,
      schema: OfficeAssignmentDtoSchema,
    });
  },
  updateAssignment(
    tenantId: string,
    officeId: string,
    assignmentId: string,
    body: UpdateOfficeAssignmentRequest
  ) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/members/${encodeURIComponent(assignmentId)}`,
      {
        method: "PATCH",
        body,
        schema: OfficeAssignmentDtoSchema,
      }
    );
  },
  attachCustomRole(
    tenantId: string,
    officeId: string,
    assignmentId: string,
    body: AssignCustomRoleRequest
  ) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/members/${encodeURIComponent(assignmentId)}/custom-roles`,
      {
        method: "POST",
        body,
        schema: OfficeAssignmentCustomRolesResponseSchema,
      }
    );
  },
  detachCustomRole(tenantId: string, officeId: string, assignmentId: string, roleId: string) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/members/${encodeURIComponent(assignmentId)}/custom-roles/${encodeURIComponent(roleId)}`,
      {
        method: "DELETE",
        schema: OfficeAssignmentCustomRolesResponseSchema,
      }
    );
  },
};
