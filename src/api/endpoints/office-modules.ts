import {
  OfficeConfigSettingsDtoSchema,
  OfficeModuleDtoSchema,
  OfficeModulesDtoSchema,
  type OfficeConfigSettingsDto,
  type OfficeModuleDto,
  type OfficeModuleKey,
  type OfficeModulesDto,
  type UpdateOfficeConfigSettingsRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

function modulesBase(tenantId: string, officeId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}/modules`;
}

function configSettingsPath(tenantId: string, officeId: string): string {
  return `/tenants/${enc(tenantId)}/offices/${enc(officeId)}/config/settings`;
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

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/config/settings */
  getConfigSettings(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<OfficeConfigSettingsDto> {
    return apiFetch(configSettingsPath(tenantId, officeId), {
      schema: OfficeConfigSettingsDtoSchema,
      signal,
    });
  },

  /** PATCH /api/v1/tenants/{tenantId}/offices/{officeId}/config/settings */
  updateConfigSettings(
    tenantId: string,
    officeId: string,
    body: UpdateOfficeConfigSettingsRequest
  ): Promise<OfficeConfigSettingsDto> {
    return apiFetch(configSettingsPath(tenantId, officeId), {
      method: "PATCH",
      body,
      schema: OfficeConfigSettingsDtoSchema,
    });
  },
};
