import { z } from "zod";
import {
  CreateTenantRoleRequestSchema,
  TenantRolesListDtoSchema,
  TenantSettingsDtoSchema,
  TenantStudioRoleDtoSchema,
  UpdateTenantRoleRequestSchema,
  UpdateTenantSettingsRequestSchema,
  UuidV7Schema,
} from "../index";
import { err, type EndpointDefinition } from "./types";

const TenantIdParamsSchema = z.object({ tenantId: UuidV7Schema }).strict();
const TenantRoleParamsSchema = z.object({ tenantId: UuidV7Schema, roleId: UuidV7Schema }).strict();

export const TENANT_ROLES_ENDPOINTS: readonly EndpointDefinition[] = [
  {
    method: "get",
    path: "/api/v1/tenants/{tenantId}/roles",
    operationId: "listTenantRoles",
    domain: "tenant-roles",
    source: "proposed",
    summary: "List tenant and office roles in the Tenant Roles studio",
    permission: "tenant:roles:read (not enforced yet, #3)",
    params: TenantIdParamsSchema,
    response: { status: 200, schema: TenantRolesListDtoSchema },
    errors: [err(403, ["FORBIDDEN"]), err(404, ["TENANT_NOT_FOUND"]), err(422, ["VALIDATION_ERROR"])],
  },
  {
    method: "post",
    path: "/api/v1/tenants/{tenantId}/roles",
    operationId: "createTenantRole",
    domain: "tenant-roles",
    source: "proposed",
    summary: "Create a custom tenant or office role",
    permission: "tenant:roles:create (not enforced yet, #3)",
    params: TenantIdParamsSchema,
    body: CreateTenantRoleRequestSchema,
    response: { status: 201, schema: TenantStudioRoleDtoSchema },
    errors: [
      err(400, ["INVALID_JSON", "VALIDATION_ERROR"]),
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "OFFICE_NOT_FOUND"]),
      err(422, ["VALIDATION_ERROR"]),
    ],
  },
  {
    method: "patch",
    path: "/api/v1/tenants/{tenantId}/roles/{roleId}",
    operationId: "updateTenantRole",
    domain: "tenant-roles",
    source: "proposed",
    summary: "Update a custom role in the Tenant Roles studio",
    permission: "tenant:roles:edit (not enforced yet, #3)",
    params: TenantRoleParamsSchema,
    body: UpdateTenantRoleRequestSchema,
    response: { status: 200, schema: TenantStudioRoleDtoSchema },
    errors: [
      err(400, ["INVALID_JSON", "VALIDATION_ERROR"]),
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
    source: "proposed",
    summary: "Delete an unused custom role in the Tenant Roles studio",
    permission: "tenant:roles:delete (not enforced yet, #3)",
    params: TenantRoleParamsSchema,
    response: { status: 204, schema: null, description: "Tenant role deleted" },
    errors: [
      err(403, ["FORBIDDEN"]),
      err(404, ["TENANT_NOT_FOUND", "ROLE_NOT_FOUND"]),
      err(409, ["ROLE_BUILT_IN", "ROLE_IN_USE"]),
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
    permission: "tenant:settings:read (not enforced yet, #3)",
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
    permission: "tenant:settings:manage (not enforced yet, #3)",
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
