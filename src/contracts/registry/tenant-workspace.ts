import { z } from "zod";
import {
  CreateInvitationRequestSchema,
  CreateOfficeRequestSchema,
  MembershipStatusSchema,
  OfficeWithRoleDtoSchema,
  OfficeDtoSchema,
  TenantInvitationDtoSchema,
  TenantMemberDtoSchema,
  UpdateMemberStatusRequestSchema,
  UpdateOfficeRequestSchema,
  UuidV7Schema,
} from "../index";
import { err, type EndpointDefinition } from "./types";

const TenantIdParamsSchema = z.object({ tenantId: UuidV7Schema }).strict();
const TenantOfficeParamsSchema = z
  .object({ tenantId: UuidV7Schema, officeId: UuidV7Schema })
  .strict();
const TenantMembershipParamsSchema = z
  .object({ tenantId: UuidV7Schema, membershipId: UuidV7Schema })
  .strict();
const TenantInvitationParamsSchema = z
  .object({ tenantId: UuidV7Schema, invitationId: UuidV7Schema })
  .strict();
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

export const TENANT_WORKSPACE_ENDPOINTS: readonly EndpointDefinition[] = [
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/offices",
    operationId: "listTenantWorkspaceOffices",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "List offices within a tenant",
    permission: "office:list",
    params: TenantIdParamsSchema,
    response: { status: 200, schema: z.array(OfficeDtoSchema) },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/my-offices",
    operationId: "listMyTenantOffices",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "List the offices the signed-in user or member can enter within a tenant",
    permission: "authenticated",
    params: TenantIdParamsSchema,
    response: { status: 200, schema: z.array(OfficeWithRoleDtoSchema) },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(404, ["TENANT_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/offices",
    operationId: "createTenantWorkspaceOffice",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "Create an office within a tenant",
    permission: "office:create",
    params: TenantIdParamsSchema,
    body: CreateOfficeRequestSchema,
    response: { status: 201, schema: OfficeDtoSchema },
    errors: [
      err(400, ["INVALID_JSON"]),
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND"]),
      err(409, ["TENANT_ARCHIVED", "OFFICE_SLUG_CONFLICT"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "patch",
    path: "/api/v1/tenants/{tenantId}/offices/{officeId}",
    operationId: "updateTenantWorkspaceOffice",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "Update an office name, slug, or status",
    permission: "office:manage",
    params: TenantOfficeParamsSchema,
    body: UpdateOfficeRequestSchema,
    response: { status: 200, schema: OfficeDtoSchema },
    errors: [
      err(400, ["INVALID_JSON"]),
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "OFFICE_NOT_FOUND"]),
      err(409, ["TENANT_ARCHIVED", "OFFICE_SLUG_CONFLICT"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/members",
    operationId: "listTenantMembers",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "List tenant members and their office assignments",
    permission: "tenant.member.read",
    params: TenantIdParamsSchema,
    response: { status: 200, schema: z.array(TenantMemberDtoSchema) },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/invitations",
    operationId: "listTenantInvitations",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "List invitations for a tenant",
    permission: "tenant.member.read",
    params: TenantIdParamsSchema,
    response: { status: 200, schema: z.array(TenantInvitationDtoSchema) },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/invitations",
    operationId: "createTenantInvitation",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "Invite a user by email to join a tenant (and optionally an office)",
    permission: "tenant.member.invite",
    params: TenantIdParamsSchema,
    body: CreateInvitationRequestSchema,
    response: { status: 201, schema: TenantInvitationDtoSchema },
    errors: [
      err(400, ["INVALID_JSON"]),
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "ROLE_NOT_FOUND", "OFFICE_NOT_FOUND"]),
      err(409, ["TENANT_ARCHIVED", "MEMBER_ALREADY_EXISTS", "INVITATION_ALREADY_PENDING"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "delete",
    path: "/api/v1/tenants/{tenantId}/invitations/{invitationId}",
    operationId: "revokeTenantInvitation",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "Revoke a pending tenant invitation",
    permission: "tenant.member.revoke_invite",
    params: TenantInvitationParamsSchema,
    response: { status: 200, schema: RevokeInvitationResponseSchema },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "INVITATION_NOT_FOUND"]),
      err(409, ["INVITATION_NOT_PENDING"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "patch",
    path: "/api/v1/tenants/{tenantId}/members/{membershipId}/status",
    operationId: "updateTenantMemberStatus",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "Suspend, revoke, or reactivate a tenant membership",
    permission: "tenant.member.remove",
    params: TenantMembershipParamsSchema,
    body: UpdateMemberStatusRequestSchema,
    response: { status: 200, schema: UpdateMemberStatusResponseSchema },
    errors: [
      err(400, ["INVALID_JSON"]),
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "MEMBER_NOT_FOUND"]),
      err(409, ["TENANT_ARCHIVED", "LAST_TENANT_ADMIN"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "delete",
    path: "/api/v1/tenants/{tenantId}/members/{membershipId}",
    operationId: "removeTenantMember",
    domain: "tenant-workspace",
    source: "qrew1",
    summary: "Permanently remove a non-owner member from a tenant",
    permission: "tenant.member.remove",
    params: TenantMembershipParamsSchema,
    response: { status: 200, schema: DeleteMemberResponseSchema },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "MEMBER_NOT_FOUND"]),
      err(409, ["TENANT_ARCHIVED", "LAST_TENANT_ADMIN"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
];
