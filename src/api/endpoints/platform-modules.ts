import {
  PlatformOfficeModulesDtoSchema,
  PlatformTenantModulesDtoSchema,
  type PlatformOfficeModulesDto,
  type PlatformTenantModulesDto,
  type UpdatePlatformOfficeModulesRequest,
  type UpdatePlatformTenantModulesRequest,
} from "@/contracts";
import { apiFetch } from "../client";

/** Platform module grants for tenants and offices (`platform.tenant.module.*`, `platform.office.module.*`). */
export const platformModulesApi = {
  getTenantModules(tenantId: string, signal?: AbortSignal): Promise<PlatformTenantModulesDto> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/modules`, {
      schema: PlatformTenantModulesDtoSchema,
      signal,
    });
  },

  updateTenantModules(
    tenantId: string,
    body: UpdatePlatformTenantModulesRequest
  ): Promise<PlatformTenantModulesDto> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/modules`, {
      method: "PUT",
      body,
      schema: PlatformTenantModulesDtoSchema,
    });
  },

  getOfficeModules(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<PlatformOfficeModulesDto> {
    return apiFetch(
      `/platform/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/modules`,
      {
        schema: PlatformOfficeModulesDtoSchema,
        signal,
      }
    );
  },

  updateOfficeModules(
    tenantId: string,
    officeId: string,
    body: UpdatePlatformOfficeModulesRequest
  ): Promise<PlatformOfficeModulesDto> {
    return apiFetch(
      `/platform/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/modules`,
      {
        method: "PUT",
        body,
        schema: PlatformOfficeModulesDtoSchema,
      }
    );
  },
};
