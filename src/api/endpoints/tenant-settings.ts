import { TenantSettingsDtoSchema, type UpdateTenantSettingsRequest } from "@/contracts";
import { apiFetch } from "../client";

export const tenantSettingsApi = {
  get(tenantId: string, signal?: AbortSignal) {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/settings`, {
      schema: TenantSettingsDtoSchema,
      signal,
    });
  },
  update(tenantId: string, body: UpdateTenantSettingsRequest) {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/settings`, {
      method: "PATCH",
      body,
      schema: TenantSettingsDtoSchema,
    });
  },
};
