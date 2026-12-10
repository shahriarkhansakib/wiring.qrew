import {
  ClearRenamedOfficeFieldsResponseSchema,
  OfficeConfigPreviewDtoSchema,
  OfficeConfigWorkspaceDtoSchema,
  OfficeConfiguredPagesDtoSchema,
  PublishOfficeConfigResponseSchema,
  type ClearRenamedOfficeFieldsRequest,
  type ClearRenamedOfficeFieldsResponse,
  type OfficeConfigPreviewDto,
  type OfficeConfigWorkspaceDto,
  type OfficeConfiguredPagesDto,
  type PublishOfficeConfigRequest,
  type PublishOfficeConfigResponse,
  type ResetOfficeConfigRequest,
  type SaveOfficeConfigDraftRequest,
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

/** GET /api/v1/offices/{officeId}/config/workspace */
export function getOfficeConfigWorkspace(
  officeId: string,
  signal?: AbortSignal
): Promise<OfficeConfigWorkspaceDto> {
  return apiFetch(`${configPath(officeId)}/workspace`, {
    schema: OfficeConfigWorkspaceDtoSchema,
    signal,
  });
}

/** GET /api/v1/offices/{officeId}/config/preview */
export function getOfficeConfigPreview(
  officeId: string,
  signal?: AbortSignal
): Promise<OfficeConfigPreviewDto> {
  return apiFetch(`${configPath(officeId)}/preview`, {
    schema: OfficeConfigPreviewDtoSchema,
    signal,
  });
}

/** PUT /api/v1/offices/{officeId}/config/draft */
export function saveOfficeConfigDraft(
  officeId: string,
  body: SaveOfficeConfigDraftRequest
): Promise<OfficeConfigWorkspaceDto> {
  return apiFetch(`${configPath(officeId)}/draft`, {
    method: "PUT",
    body,
    schema: OfficeConfigWorkspaceDtoSchema,
  });
}

/** POST /api/v1/offices/{officeId}/config/publish */
export function publishOfficeConfig(
  officeId: string,
  body: PublishOfficeConfigRequest
): Promise<PublishOfficeConfigResponse> {
  return apiFetch(`${configPath(officeId)}/publish`, {
    method: "POST",
    body,
    schema: PublishOfficeConfigResponseSchema,
  });
}

/** POST /api/v1/offices/{officeId}/config/reset */
export function resetOfficeConfig(
  officeId: string,
  body: ResetOfficeConfigRequest
): Promise<OfficeConfigWorkspaceDto> {
  return apiFetch(`${configPath(officeId)}/reset`, {
    method: "POST",
    body,
    schema: OfficeConfigWorkspaceDtoSchema,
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

/** Office configured page fields & Configuration Center API endpoints (Issues #65, #75, #85). */
export const officeConfigApi = {
  get: getOfficeConfig,
  workspace: getOfficeConfigWorkspace,
  preview: getOfficeConfigPreview,
  saveDraft: saveOfficeConfigDraft,
  publish: publishOfficeConfig,
  reset: resetOfficeConfig,
  clearRenamedFields: clearRenamedOfficeFields,
};
