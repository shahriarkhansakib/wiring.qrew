import {
  CommerceOfficeSettingsDtoSchema,
  OfficeSettingsDtoSchema,
  type CommerceOfficeSettingsDto,
  type OfficeSettingsDto,
  type UpdateOfficeSettingsRequest,
} from "@/contracts";
import { apiFetch } from "../client";
import { API_MODE, type ApiMode } from "../config";

function settingsPath(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/settings`;
}

function commerceSettingsPath(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/commerce/settings`;
}

/** Office Settings API endpoints (Issue #43, #173). */
export const officeSettingsApi = {
  /** GET /api/v1/offices/{officeId}/settings */
  get(officeId: string, signal?: AbortSignal): Promise<OfficeSettingsDto> {
    return apiFetch(settingsPath(officeId), {
      schema: OfficeSettingsDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/commerce/settings (Qrew#48) */
  getCommerce(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<CommerceOfficeSettingsDto> {
    return apiFetch(commerceSettingsPath(tenantId, officeId), {
      schema: CommerceOfficeSettingsDtoSchema,
      signal,
    });
  },

  /** PATCH /api/v1/offices/{officeId}/settings */
  update(officeId: string, body: UpdateOfficeSettingsRequest): Promise<OfficeSettingsDto> {
    return apiFetch(settingsPath(officeId), {
      method: "PATCH",
      body,
      schema: OfficeSettingsDtoSchema,
    });
  },
};

/** Reads office commerce currency from Qrew in `http` mode and from mock settings otherwise. */
export function fetchCommerceOfficeSettings(
  tenantId: string,
  officeId: string,
  signal?: AbortSignal,
  mode: ApiMode = API_MODE
): Promise<OfficeSettingsDto | CommerceOfficeSettingsDto> {
  if (mode === "http") {
    return officeSettingsApi.getCommerce(tenantId, officeId, signal);
  }
  return officeSettingsApi.get(officeId, signal);
}
