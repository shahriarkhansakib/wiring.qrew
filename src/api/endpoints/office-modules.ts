import {
  OfficeModuleDtoSchema,
  OfficeModulesDtoSchema,
  type OfficeModuleDto,
  type OfficeModuleKey,
  type OfficeModulesDto,
} from "@/contracts";
import { apiFetch } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

function modulesBase(tenantId: string, officeId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}/modules`;
}

/** Office Modules API endpoints (Issue #202). */
export const officeModulesApi = {
  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/modules */
  listOfficeModules(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<OfficeModulesDto> {
    return apiFetch(modulesBase(tenantId, officeId), {
      schema: OfficeModulesDtoSchema,
      signal,
    });
  },

  /** PUT /api/v1/tenants/{tenantId}/offices/{officeId}/modules/{moduleKey} */
  enableOfficeModule(
    tenantId: string,
    officeId: string,
    moduleKey: OfficeModuleKey
  ): Promise<OfficeModuleDto> {
    return apiFetch(`${modulesBase(tenantId, officeId)}/${enc(moduleKey)}`, {
      method: "PUT",
      schema: OfficeModuleDtoSchema,
    });
  },

  /** DELETE /api/v1/tenants/{tenantId}/offices/{officeId}/modules/{moduleKey} */
  disableOfficeModule(
    tenantId: string,
    officeId: string,
    moduleKey: OfficeModuleKey
  ): Promise<void> {
    return apiFetch(`${modulesBase(tenantId, officeId)}/${enc(moduleKey)}`, {
      method: "DELETE",
      schema: null,
    });
  },
};
