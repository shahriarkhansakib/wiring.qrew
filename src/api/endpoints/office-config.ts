import {
  OfficeConfiguredPagesDtoSchema,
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

/** Office configured page fields API endpoint (Issue #65). */
export const officeConfigApi = {
  get: getOfficeConfig,
};
