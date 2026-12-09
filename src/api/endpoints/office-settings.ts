import {
  OfficeSettingsDtoSchema,
  type OfficeSettingsDto,
  type UpdateOfficeSettingsRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function settingsPath(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/settings`;
}

/** Office Settings API endpoints (Issue #43). */
export const officeSettingsApi = {
  /** GET /api/v1/offices/{officeId}/settings */
  get(officeId: string, signal?: AbortSignal): Promise<OfficeSettingsDto> {
    return apiFetch(settingsPath(officeId), {
      schema: OfficeSettingsDtoSchema,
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
