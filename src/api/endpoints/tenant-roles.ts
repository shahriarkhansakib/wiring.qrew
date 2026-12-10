import {
  TenantRolesListDtoSchema,
  TenantStudioRoleDtoSchema,
  type CreateTenantRoleRequest,
  type UpdateTenantRoleRequest,
} from "@/contracts";
import { apiFetch } from "../client";

export const tenantRolesApi = {
  list(tenantId: string, signal?: AbortSignal) {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/roles`, {
      schema: TenantRolesListDtoSchema,
      signal,
    });
  },
  create(tenantId: string, body: CreateTenantRoleRequest) {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/roles`, {
      method: "POST",
      body,
      schema: TenantStudioRoleDtoSchema,
    });
  },
  update(tenantId: string, roleId: string, body: UpdateTenantRoleRequest) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "PATCH",
        body,
        schema: TenantStudioRoleDtoSchema,
      }
    );
  },
  delete(tenantId: string, roleId: string) {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/roles/${encodeURIComponent(roleId)}`,
      {
        method: "DELETE",
        schema: null,
      }
    );
  },
};
