import { z } from "zod";
import {
  AssignableOfficeRoleDtoSchema,
  MembershipStatusSchema,
  OfficeAssignmentDtoSchema,
  OfficeDtoSchema,
  OfficeOwnershipResponseDtoSchema,
  OfficeWithOwnerDtoSchema,
  OfficeWithRoleDtoSchema,
  TenantInvitationDtoSchema,
  TenantMemberDtoSchema,
  TenantSummaryDtoSchema,
  UuidV7Schema,
  type AddTenantMemberToOfficeRequest,
  type AssignOfficeOwnerRequest,
  type CreateInvitationRequest,
  type CreateOfficeRequest,
  type OfficeDto,
  type OfficeWithOwnerDto,
  type OfficeWithRoleDto,
  type TenantInvitationDto,
  type TenantMemberDto,
  type TenantSummaryDto,
  type TransferOfficeOwnershipRequest,
  type UpdateMemberStatusRequest,
  type UpdateOfficeRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const OfficeListSchema = z.array(OfficeWithOwnerDtoSchema);
const AssignableRoleListSchema = z.array(AssignableOfficeRoleDtoSchema);
const OfficeWithRoleListSchema = z.array(OfficeWithRoleDtoSchema);
const TenantMemberListSchema = z.array(TenantMemberDtoSchema);
const TenantInvitationListSchema = z.array(TenantInvitationDtoSchema);
const RevokeInvitationResponseSchema = z.object({
  id: UuidV7Schema,
  status: z.literal("revoked"),
});
const UpdateMemberStatusResponseSchema = z.object({
  id: UuidV7Schema,
  status: MembershipStatusSchema,
});
function officePath(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`;
}

const DeleteMemberResponseSchema = z.object({
  id: UuidV7Schema,
  email: z.string().email(),
  deleted: z.literal(true),
});

export const tenantWorkspaceApi = {
  /** GET /api/v1/tenants/{tenantId}/summary (Qrew) */
  getSummary(tenantId: string, signal?: AbortSignal): Promise<TenantSummaryDto> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/summary`, {
      schema: TenantSummaryDtoSchema,
      signal,
    });
  },

  listOffices(tenantId: string, signal?: AbortSignal): Promise<OfficeWithOwnerDto[]> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/offices`, {
      schema: OfficeListSchema,
      signal,
    });
  },

  /** The offices this session can enter (owners: all; staff: assigned). Needs no `office:list`. */
  listMyOffices(tenantId: string, signal?: AbortSignal): Promise<OfficeWithRoleDto[]> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/my-offices`, {
      schema: OfficeWithRoleListSchema,
      signal,
    });
  },

  createOffice(tenantId: string, body: CreateOfficeRequest): Promise<OfficeDto> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/offices`, {
      method: "POST",
      body,
      schema: OfficeDtoSchema,
    });
  },

  updateOffice(tenantId: string, officeId: string, body: UpdateOfficeRequest): Promise<OfficeDto> {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`,
      {
        method: "PATCH",
        body,
        schema: OfficeDtoSchema,
      }
    );
  },

  /** Tenant Owner only: sets or changes the Office Owner. */
  assignOfficeOwner(tenantId: string, officeId: string, body: AssignOfficeOwnerRequest) {
    return apiFetch(`${officePath(tenantId, officeId)}/owner`, {
      method: "PUT",
      body,
      schema: OfficeOwnershipResponseDtoSchema,
    });
  },

  /** The Office Owner (or Tenant Owner) moves ownership to an active office member. */
  transferOfficeOwnership(
    tenantId: string,
    officeId: string,
    body: TransferOfficeOwnershipRequest
  ) {
    return apiFetch(`${officePath(tenantId, officeId)}/ownership/transfer`, {
      method: "POST",
      body,
      schema: OfficeOwnershipResponseDtoSchema,
    });
  },

  listAssignableOfficeRoles(tenantId: string, officeId: string, signal?: AbortSignal) {
    return apiFetch(`${officePath(tenantId, officeId)}/assignable-roles`, {
      schema: AssignableRoleListSchema,
      signal,
    });
  },

  addMemberToOffice(tenantId: string, officeId: string, body: AddTenantMemberToOfficeRequest) {
    return apiFetch(`${officePath(tenantId, officeId)}/tenant-members`, {
      method: "POST",
      body,
      schema: OfficeAssignmentDtoSchema,
    });
  },

  listMembers(tenantId: string, signal?: AbortSignal): Promise<TenantMemberDto[]> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/members`, {
      schema: TenantMemberListSchema,
      signal,
    });
  },

  listInvitations(tenantId: string, signal?: AbortSignal): Promise<TenantInvitationDto[]> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/invitations`, {
      schema: TenantInvitationListSchema,
      signal,
    });
  },

  createInvitation(tenantId: string, body: CreateInvitationRequest): Promise<TenantInvitationDto> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/invitations`, {
      method: "POST",
      body,
      schema: TenantInvitationDtoSchema,
    });
  },

  revokeInvitation(tenantId: string, invitationId: string) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/invitations/${encodeURIComponent(invitationId)}`,
      {
        method: "DELETE",
        schema: RevokeInvitationResponseSchema,
      }
    );
  },

  updateMemberStatus(tenantId: string, membershipId: string, body: UpdateMemberStatusRequest) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(membershipId)}/status`,
      {
        method: "PATCH",
        body,
        schema: UpdateMemberStatusResponseSchema,
      }
    );
  },

  removeMember(tenantId: string, membershipId: string) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(membershipId)}`,
      {
        method: "DELETE",
        schema: DeleteMemberResponseSchema,
      }
    );
  },
};
