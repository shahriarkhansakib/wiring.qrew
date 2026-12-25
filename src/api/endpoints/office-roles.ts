import { z } from "zod";
import {
  AttachedRoleDtoSchema,
  OfficeAssignmentDtoSchema,
  PermissionCatalogItemDtoSchema,
  RoleDtoSchema,
  TenantInvitationDtoSchema,
  UuidV7Schema,
  type AssignCustomRoleRequest,
  type AssignOfficeMemberRequest,
  type CreateOfficeCustomRoleRequest,
  type CreateOfficeInvitationRequest,
  type UpdateCustomRoleRequest,
  type UpdateOfficeAssignmentRequest,
} from "@/contracts";
import { apiFetch } from "../client";
import { officeSetupPath, type SetupScope } from "../office-path";

const DeletedRoleResponseSchema = z.object({ deleted: z.literal(true) });
const RevokeInvitationResponseSchema = z.object({
  id: UuidV7Schema,
  status: z.literal("revoked"),
});
const OfficeAssignmentCustomRolesResponseSchema = z.object({
  assignmentId: UuidV7Schema,
  customRoles: z.array(AttachedRoleDtoSchema),
});

function officeBase(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`;
}

/** The role definitions of an office; assigning them stays with the customer. */
export function createRoleDefinitionsApi(scope: SetupScope) {
  const base = (tenantId: string, officeId: string) => officeSetupPath(scope, tenantId, officeId);

  return {
    list(tenantId: string, officeId: string, signal?: AbortSignal) {
      return apiFetch(`${base(tenantId, officeId)}/roles`, {
        schema: z.array(RoleDtoSchema),
        signal,
      });
    },
    create(tenantId: string, officeId: string, body: CreateOfficeCustomRoleRequest) {
      return apiFetch(`${base(tenantId, officeId)}/roles`, {
        method: "POST",
        body,
        schema: RoleDtoSchema,
      });
    },
    update(tenantId: string, officeId: string, roleId: string, body: UpdateCustomRoleRequest) {
      return apiFetch(
        `${base(tenantId, officeId)}/roles/${encodeURIComponent(roleId)}`,
        {
          method: "PATCH",
          body,
          schema: RoleDtoSchema,
        }
      );
    },
    delete(tenantId: string, officeId: string, roleId: string) {
      return apiFetch(
        `${base(tenantId, officeId)}/roles/${encodeURIComponent(roleId)}`,
        {
          method: "DELETE",
          schema: DeletedRoleResponseSchema,
        }
      );
    },
  };
}

/** GET /api/v1/platform/.../roles/permissions: what an office role may hold. */
export function listPlatformOfficeRolePermissions(
  tenantId: string,
  officeId: string,
  signal?: AbortSignal
) {
  return apiFetch(`${officeSetupPath("platform", tenantId, officeId)}/roles/permissions`, {
    schema: PermissionCatalogItemDtoSchema.array(),
    signal,
  });
}

export const officeRolesApi = {
  ...createRoleDefinitionsApi("office"),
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
  listInvitations(tenantId: string, officeId: string, signal?: AbortSignal) {
    return apiFetch(`${officeBase(tenantId, officeId)}/invitations`, {
      schema: z.array(TenantInvitationDtoSchema),
      signal,
    });
  },
  createInvitation(tenantId: string, officeId: string, body: CreateOfficeInvitationRequest) {
    return apiFetch(`${officeBase(tenantId, officeId)}/invitations`, {
      method: "POST",
      body,
      schema: TenantInvitationDtoSchema,
    });
  },
  revokeInvitation(tenantId: string, officeId: string, invitationId: string) {
    return apiFetch(
      `${officeBase(tenantId, officeId)}/invitations/${encodeURIComponent(invitationId)}`,
      {
        method: "DELETE",
        schema: RevokeInvitationResponseSchema,
      }
    );
  },
};
