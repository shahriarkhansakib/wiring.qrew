import { z } from "zod";
import {
  AttachedRoleDtoSchema,
  RoleDtoSchema,
  UuidV7Schema,
  type AssignCustomRoleRequest,
  type CreateCustomRoleRequest,
  type UpdateCustomRoleRequest,
  type UpdateMemberRoleRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const DeletedRoleResponseSchema = z.object({ deleted: z.literal(true) });
const UpdateMemberRoleResponseSchema = z.object({
  id: UuidV7Schema,
  roleId: UuidV7Schema.nullable(),
  roleKey: z.string().nullable(),
});
const MemberCustomRolesResponseSchema = z.object({
  membershipId: UuidV7Schema,
  customRoles: z.array(AttachedRoleDtoSchema),
});

export const tenantRolesApi = {
  list(tenantId: string, officeId?: string, signal?: AbortSignal) {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/roles`, {
      query: officeId ? { officeId } : undefined,
      schema: z.array(RoleDtoSchema),
      signal,
    });
  },
  create(tenantId: string, body: CreateCustomRoleRequest) {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/roles`, {
      method: "POST",
      body,
      schema: RoleDtoSchema,
    });
  },
  update(tenantId: string, roleId: string, body: UpdateCustomRoleRequest) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "PATCH",
        body,
        schema: RoleDtoSchema,
      }
    );
  },
  delete(tenantId: string, roleId: string) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "DELETE",
        schema: DeletedRoleResponseSchema,
      }
    );
  },
  updateMemberRole(tenantId: string, membershipId: string, body: UpdateMemberRoleRequest) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(membershipId)}/role`,
      {
        method: "PATCH",
        body,
        schema: UpdateMemberRoleResponseSchema,
      }
    );
  },
  attachMemberCustomRole(tenantId: string, membershipId: string, body: AssignCustomRoleRequest) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(membershipId)}/custom-roles`,
      {
        method: "POST",
        body,
        schema: MemberCustomRolesResponseSchema,
      }
    );
  },
  detachMemberCustomRole(tenantId: string, membershipId: string, roleId: string) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(membershipId)}/custom-roles/${encodeURIComponent(roleId)}`,
      {
        method: "DELETE",
        schema: MemberCustomRolesResponseSchema,
      }
    );
  },
};
