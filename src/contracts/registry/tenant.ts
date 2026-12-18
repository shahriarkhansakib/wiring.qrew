import { z } from "zod";
import {
  AssignCustomRoleRequestSchema,
  AttachedRoleDtoSchema,
  CreateCustomRoleRequestSchema,
  RoleDtoSchema,
  TenantSettingsDtoSchema,
  UpdateCustomRoleRequestSchema,
  UpdateMemberRoleRequestSchema,
  UpdateTenantSettingsRequestSchema,
  UuidV7Schema,
} from "../index";
import { err, type EndpointDefinition } from "./types";

const TenantIdParamsSchema = z.object({ tenantId: UuidV7Schema }).strict();
const TenantRoleParamsSchema = z.object({ tenantId: UuidV7Schema, roleId: UuidV7Schema }).strict();
const TenantMembershipParamsSchema = z
  .object({ tenantId: UuidV7Schema, membershipId: UuidV7Schema })
  .strict();
const TenantMembershipCustomRoleParamsSchema = z
  .object({ tenantId: UuidV7Schema, membershipId: UuidV7Schema, roleId: UuidV7Schema })
  .strict();
const ListTenantRolesQuerySchema = z.object({ officeId: UuidV7Schema.optional() });
const DeletedRoleResponseSchema = z.object({ deleted: z.literal(true) });
const UpdateMemberRoleResponseSchema = z.object({
  id: UuidV7Schema,
  roleId: UuidV7Schema,
  roleKey: z.string(),
});
const MemberCustomRolesResponseSchema = z.object({
  membershipId: UuidV7Schema,
  customRoles: z.array(AttachedRoleDtoSchema),
});

export const TENANT_ROLES_ENDPOINTS: readonly EndpointDefinition[] = [
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/roles",
    operationId: "listTenantRoles",
    domain: "tenant-roles",
    source: "qrew1",
    summary: "List system and custom roles available within a tenant (and optionally an office)",
    permission: "tenant.role.read",
    params: TenantIdParamsSchema,
    query: ListTenantRolesQuerySchema,
    response: { status: 200, schema: z.array(RoleDtoSchema) },
    errors: [err(401, ["UNAUTHORIZED"]), err(403, ["FORBIDDEN"]), err(404, ["TENANT_NOT_FOUND"]), err(422, ["VALIDATION_ERROR"])],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/roles",
    operationId: "createTenantRole",
    domain: "tenant-roles",
    source: "qrew1",
    summary: "Create a custom tenant or office role with eligible permissions",
    permission: "tenant.role.create",
    params: TenantIdParamsSchema,
    body: CreateCustomRoleRequestSchema,
    response: { status: 201, schema: RoleDtoSchema },
    errors: [
      err(400, ["INVALID_JSON", "VALIDATION_ERROR"]),
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "OFFICE_NOT_FOUND"]),
      err(409, ["CONFLICT"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "patch",
    path: "/api/v1/tenants/{tenantId}/roles/{roleId}",
    operationId: "updateTenantRole",
    domain: "tenant-roles",
    source: "qrew1",
    summary: "Update a custom role name or granted permissions",
    permission: "tenant.role.update",
    params: TenantRoleParamsSchema,
    body: UpdateCustomRoleRequestSchema,
    response: { status: 200, schema: RoleDtoSchema },
    errors: [
      err(400, ["INVALID_JSON", "VALIDATION_ERROR"]),
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "ROLE_NOT_FOUND"]),
      err(409, ["ROLE_BUILT_IN"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "delete",
    path: "/api/v1/tenants/{tenantId}/roles/{roleId}",
    operationId: "deleteTenantRole",
    domain: "tenant-roles",
    source: "qrew1",
    summary: "Delete an unused custom role from a tenant",
    permission: "tenant.role.delete",
    params: TenantRoleParamsSchema,
    response: { status: 200, schema: DeletedRoleResponseSchema },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "ROLE_NOT_FOUND"]),
      err(409, ["ROLE_BUILT_IN", "ROLE_IN_USE"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "patch",
    path: "/api/v1/tenants/{tenantId}/members/{membershipId}/role",
    operationId: "updateTenantMembershipRole",
    domain: "tenant-roles",
    source: "qrew1",
    summary: "Update a tenant member base role (enforces last-owner protection)",
    permission: "tenant.member.assign_role",
    params: TenantMembershipParamsSchema,
    body: UpdateMemberRoleRequestSchema,
    response: { status: 200, schema: UpdateMemberRoleResponseSchema },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "MEMBER_NOT_FOUND", "ROLE_NOT_FOUND"]),
      err(409, ["LAST_TENANT_ADMIN", "CONFLICT"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/members/{membershipId}/custom-roles",
    operationId: "attachTenantMemberCustomRole",
    domain: "tenant-roles",
    source: "qrew1",
    summary: "Attach an additional custom tenant role to a member without replacing their base role",
    permission: "tenant.member.assign_role",
    params: TenantMembershipParamsSchema,
    body: AssignCustomRoleRequestSchema,
    response: { status: 200, schema: MemberCustomRolesResponseSchema },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "MEMBER_NOT_FOUND", "ROLE_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "delete",
    path: "/api/v1/tenants/{tenantId}/members/{membershipId}/custom-roles/{roleId}",
    operationId: "detachTenantMemberCustomRole",
    domain: "tenant-roles",
    source: "qrew1",
    summary: "Remove an additional custom tenant role from a member",
    permission: "tenant.member.assign_role",
    params: TenantMembershipCustomRoleParamsSchema,
    response: { status: 200, schema: MemberCustomRolesResponseSchema },
    errors: [
      err(401, ["UNAUTHORIZED"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "MEMBER_NOT_FOUND", "ROLE_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
];

export const TENANT_SETTINGS_ENDPOINTS: readonly EndpointDefinition[] = [
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/settings",
    operationId: "getTenantSettings",
    domain: "tenant-settings",
    source: "proposed",
    summary: "Get tenant organization profile, domain, and plan summary",
    permission: "tenant.read (not enforced yet, #3)",
    params: TenantIdParamsSchema,
    response: { status: 200, schema: TenantSettingsDtoSchema },
    errors: [
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "PLAN_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "patch",
    path: "/api/v1/tenants/{tenantId}/settings",
    operationId: "updateTenantSettings",
    domain: "tenant-settings",
    source: "proposed",
    summary: "Update tenant organization name or custom domain",
    permission: "tenant.update (not enforced yet, #3)",
    params: TenantIdParamsSchema,
    body: UpdateTenantSettingsRequestSchema,
    response: { status: 200, schema: TenantSettingsDtoSchema },
    errors: [
      err(400, ["INVALID_JSON", "VALIDATION_ERROR"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "PLAN_NOT_FOUND"]),
      err(409, ["TENANT_DOMAIN_TAKEN"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
];
