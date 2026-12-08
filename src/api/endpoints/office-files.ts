import {
  OfficeFileDtoSchema,
  PaginatedOfficeFilesResponseSchema,
  type AdvanceOfficeFileStageRequest,
  type ArchiveOfficeFileRequest,
  type CreateOfficeFileRequest,
  type ListOfficeFilesQuery,
  type OfficeFileDto,
  type PaginatedOfficeFilesResponse,
  type UpdateOfficeFileRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function filesBase(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/files`;
}

function filePath(officeId: string, fileId: string): string {
  return `${filesBase(officeId)}/${encodeURIComponent(fileId)}`;
}

/** Office Files & QrewFlow stages API endpoints (Issue #43). */
export const officeFilesApi = {
  /** GET /api/v1/offices/{officeId}/files */
  list(
    officeId: string,
    query: Partial<ListOfficeFilesQuery> = {},
    signal?: AbortSignal
  ): Promise<PaginatedOfficeFilesResponse> {
    return apiFetch(filesBase(officeId), {
      query: { ...query },
      schema: PaginatedOfficeFilesResponseSchema,
      signal,
    });
  },

  /** GET /api/v1/offices/{officeId}/files/{fileId} */
  get(officeId: string, fileId: string, signal?: AbortSignal): Promise<OfficeFileDto> {
    return apiFetch(filePath(officeId, fileId), {
      schema: OfficeFileDtoSchema,
      signal,
    });
  },

  /** POST /api/v1/offices/{officeId}/files -> 201 */
  create(officeId: string, body: CreateOfficeFileRequest): Promise<OfficeFileDto> {
    return apiFetch(filesBase(officeId), {
      method: "POST",
      body,
      schema: OfficeFileDtoSchema,
    });
  },

  /** PATCH /api/v1/offices/{officeId}/files/{fileId} */
  update(officeId: string, fileId: string, body: UpdateOfficeFileRequest): Promise<OfficeFileDto> {
    return apiFetch(filePath(officeId, fileId), {
      method: "PATCH",
      body,
      schema: OfficeFileDtoSchema,
    });
  },

  /** POST /api/v1/offices/{officeId}/files/{fileId}/stage */
  advanceStage(
    officeId: string,
    fileId: string,
    body: AdvanceOfficeFileStageRequest
  ): Promise<OfficeFileDto> {
    return apiFetch(`${filePath(officeId, fileId)}/stage`, {
      method: "POST",
      body,
      schema: OfficeFileDtoSchema,
    });
  },

  /** POST /api/v1/offices/{officeId}/files/{fileId}/archive */
  archive(officeId: string, fileId: string, body: ArchiveOfficeFileRequest): Promise<OfficeFileDto> {
    return apiFetch(`${filePath(officeId, fileId)}/archive`, {
      method: "POST",
      body,
      schema: OfficeFileDtoSchema,
    });
  },
};
