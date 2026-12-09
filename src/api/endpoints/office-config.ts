import {
  ClearRenamedOfficeFieldsResponseSchema,
  OfficeConfiguredPagesDtoSchema,
  type ClearRenamedOfficeFieldsRequest,
  type ClearRenamedOfficeFieldsResponse,
  type OfficeConfiguredPagesDto,
} from "@/contracts";
import { apiFetch } from "../client";

function configPath(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/config`;
}

/** GET /api/v1/offices/{officeId}/config */
export function getOfficeConfig(
  officeId: string,
  signal?: AbortSignal
): Promise<OfficeConfiguredPagesDto> {
  return apiFetch(configPath(officeId), {
    schema: OfficeConfiguredPagesDtoSchema,
    signal,
  });
}

/** POST /api/v1/offices/{officeId}/config/clear-renamed-fields */
export function clearRenamedOfficeFields(
  officeId: string,
  body: ClearRenamedOfficeFieldsRequest
): Promise<ClearRenamedOfficeFieldsResponse> {
  return apiFetch(`${configPath(officeId)}/clear-renamed-fields`, {
    method: "POST",
    body,
    schema: ClearRenamedOfficeFieldsResponseSchema,
  });
}

/** Office configured page fields API endpoint (Issue #65, #85). */
export const officeConfigApi = {
  get: getOfficeConfig,
  clearRenamedFields: clearRenamedOfficeFields,
};
