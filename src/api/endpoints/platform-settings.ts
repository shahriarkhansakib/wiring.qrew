import {
  PlatformSettingsDtoSchema,
  PlatformSettingsReadResponseSchema,
  type PlatformSettingsDto,
  type PlatformSettingsReadResponse,
  type UpdatePlatformSettingsRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const SETTINGS_PATH = "/super-admin/platform-settings";

/** Super Admin → Platform Settings. Permissions: `platform:settings:read` / `platform:settings:manage`. */
export const platformSettingsApi = {
  /** GET /api/v1/super-admin/platform-settings */
  get(signal?: AbortSignal): Promise<PlatformSettingsReadResponse> {
    return apiFetch(SETTINGS_PATH, {
      schema: PlatformSettingsReadResponseSchema,
      signal,
    });
  },

  /** PATCH /api/v1/super-admin/platform-settings */
  update(body: UpdatePlatformSettingsRequest): Promise<PlatformSettingsDto> {
    return apiFetch(SETTINGS_PATH, {
      method: "PATCH",
      body,
      schema: PlatformSettingsDtoSchema,
    });
  },
};
