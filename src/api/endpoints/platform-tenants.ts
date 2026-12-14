import { z } from "zod";
import {
  DeletePlatformTenantResponseSchema,
  PlatformTenantListItemDtoSchema,
  PlatformTenantListResponseSchema,
  PlatformTenantOfficeDtoSchema,
  PlatformTenantOfficeListResponseSchema,
  PlatformTenantSummaryDtoSchema,
  TenantDtoSchema,
  type ArchivePlatformTenantRequest,
  type CreatePlatformTenantOfficeRequest,
  type CreatePlatformTenantRequest,
  type DeletePlatformTenantResponse,
  type PlatformTenantListItemDto,
  type PlatformTenantListResponse,
  type PlatformTenantOfficeDto,
  type PlatformTenantOfficeListResponse,
  type TenantDto,
  type UpdatePlatformTenantRequest,
  type UpdatePlatformTenantStatusRequest,
} from "@/contracts";
import { apiFetch } from "../client";
import { API_MODE, type ApiMode } from "../config";

const PlatformTenantSummaryListSchema = z.array(PlatformTenantSummaryDtoSchema);

/** Platform → tenants. Read: `platform:tenants:read`, write: `platform:tenants:manage`. */
export const platformTenantsApi = {
  /** GET /api/v1/platform/tenants — Qrew summary list in `http` mode; proposed list-item fields in mock/hybrid. */
  list(signal?: AbortSignal, mode: ApiMode = API_MODE): Promise<PlatformTenantListResponse> {
    const schema = mode === "http" ? PlatformTenantSummaryListSchema : PlatformTenantListResponseSchema;
    return apiFetch("/platform/tenants", { schema, signal });
  },

  /** POST /api/v1/platform/tenants -> 201 */
  create(body: CreatePlatformTenantRequest): Promise<PlatformTenantListItemDto> {
    return apiFetch("/platform/tenants", {
      method: "POST",
      body,
      schema: PlatformTenantListItemDtoSchema,
    });
  },

  /** PATCH /api/v1/platform/tenants/{tenantId} */
  update(tenantId: string, body: UpdatePlatformTenantRequest): Promise<PlatformTenantListItemDto> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}`, {
      method: "PATCH",
      body,
      schema: PlatformTenantListItemDtoSchema,
    });
  },

  /** PATCH /api/v1/platform/tenants/{tenantId}/status (Qrew) */
  updateStatus(tenantId: string, body: UpdatePlatformTenantStatusRequest): Promise<TenantDto> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/status`, {
      method: "PATCH",
      body,
      schema: TenantDtoSchema,
    });
  },

  /** POST /api/v1/platform/tenants/{tenantId}/archive */
  archive(tenantId: string, body: ArchivePlatformTenantRequest): Promise<PlatformTenantListItemDto> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/archive`, {
      method: "POST",
      body,
      schema: PlatformTenantListItemDtoSchema,
    });
  },

  /** DELETE /api/v1/platform/tenants/{tenantId} */
  delete(tenantId: string): Promise<DeletePlatformTenantResponse> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}`, {
      method: "DELETE",
      schema: DeletePlatformTenantResponseSchema,
    });
  },

  /** GET /api/v1/platform/tenants/{tenantId}/offices (proposed). */
  listOffices(tenantId: string, signal?: AbortSignal): Promise<PlatformTenantOfficeListResponse> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/offices`, {
      schema: PlatformTenantOfficeListResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/platform/tenants/{tenantId}/offices -> 201 */
  createOffice(
    tenantId: string,
    body: CreatePlatformTenantOfficeRequest
  ): Promise<PlatformTenantOfficeDto> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/offices`, {
      method: "POST",
      body,
      schema: PlatformTenantOfficeDtoSchema,
    });
  },
};
