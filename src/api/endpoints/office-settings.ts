import {
  CommerceOfficeSettingsDtoSchema,
  OfficeSettingsDtoSchema,
  type CommerceOfficeSettingsDto,
  type OfficeSettingsDto,
  type UpdateOfficeCurrencyRequest,
  type UpdateOfficeSettingsRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function settingsPath(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/settings`;
}

function commerceSettingsPath(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/commerce/settings`;
}

function platformCurrencyPath(tenantId: string, officeId: string): string {
  return `/platform/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/currency`;
}

/** Office Settings API endpoints (Issue #43, #173, Qrew#143). */
export const officeSettingsApi = {
  /** GET /api/v1/offices/{officeId}/settings */
  get(officeId: string, signal?: AbortSignal): Promise<OfficeSettingsDto> {
    return apiFetch(settingsPath(officeId), {
      schema: OfficeSettingsDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/commerce/settings (Qrew#48, Qrew#143) */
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

  /** GET /api/v1/platform/tenants/{tenantId}/offices/{officeId}/currency (Qrew#143) */
  getPlatformCurrency(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<CommerceOfficeSettingsDto> {
    return apiFetch(platformCurrencyPath(tenantId, officeId), {
      schema: CommerceOfficeSettingsDtoSchema,
      signal,
    });
  },

  /** PUT /api/v1/platform/tenants/{tenantId}/offices/{officeId}/currency (Qrew#143) */
  updatePlatformCurrency(
    tenantId: string,
    officeId: string,
    body: UpdateOfficeCurrencyRequest
  ): Promise<CommerceOfficeSettingsDto> {
    return apiFetch(platformCurrencyPath(tenantId, officeId), {
      method: "PUT",
      body,
      schema: CommerceOfficeSettingsDtoSchema,
    });
  },
};

/** Reads office currency from Qrew's `/tenants/{tenantId}/offices/{officeId}/commerce/settings` route. */
export function fetchCommerceOfficeSettings(
  tenantId: string,
  officeId: string,
  signal?: AbortSignal
): Promise<CommerceOfficeSettingsDto> {
  return officeSettingsApi.getCommerce(tenantId, officeId, signal);
}
