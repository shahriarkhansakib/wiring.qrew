import {
  OfficeTermsDtoSchema,
  type OfficeTermsDto,
  type UpdateOfficeTermsRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function termsPath(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/terms`;
}

/** Proposed Office Config Labels & Terms API endpoints. */
export const officeTermsApi = {
  get(officeId: string, signal?: AbortSignal): Promise<OfficeTermsDto> {
    return apiFetch(termsPath(officeId), {
      schema: OfficeTermsDtoSchema,
      signal,
    });
  },

  update(officeId: string, body: UpdateOfficeTermsRequest): Promise<OfficeTermsDto> {
    return apiFetch(termsPath(officeId), {
      method: "PATCH",
      body,
      schema: OfficeTermsDtoSchema,
    });
  },
};
