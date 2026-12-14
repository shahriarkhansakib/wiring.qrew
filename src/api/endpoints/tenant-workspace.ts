import { z } from "zod";
import {
  MembershipStatusSchema,
  OfficeAssignmentDtoSchema,
  OfficeDtoSchema,
  TenantInvitationDtoSchema,
  TenantMemberDtoSchema,
  UuidV7Schema,
  type CreateInvitationRequest,
  type CreateOfficeRequest,
  type OfficeAssignmentDto,
  type OfficeDto,
  type TenantInvitationDto,
  type TenantMemberDto,
  type UpdateMemberStatusRequest,
  type UpdateOfficeRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const OfficeAssignmentListSchema = z.array(OfficeAssignmentDtoSchema);
const OfficeListSchema = z.array(OfficeDtoSchema);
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
const DeleteMemberResponseSchema = z.object({
  id: UuidV7Schema,
  email: z.string().email(),
  deleted: z.literal(true),
});

export const tenantWorkspaceApi = {
  listOffices(tenantId: string, signal?: AbortSignal): Promise<OfficeDto[]> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/offices`, {
      schema: OfficeListSchema,
      signal,
    });
  },

  listMyOffices(tenantId: string, signal?: AbortSignal): Promise<OfficeAssignmentDto[]> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/my-offices`, {
      schema: OfficeAssignmentListSchema,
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
