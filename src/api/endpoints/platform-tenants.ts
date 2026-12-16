import {
  DeletePlatformTenantResponseSchema,
  PaginatedPlatformTenantOfficesResponseSchema,
  PaginatedPlatformTenantsResponseSchema,
  PlatformSummaryDtoSchema,
  PlatformTenantListItemDtoSchema,
  PlatformTenantOfficeDtoSchema,
  TenantDtoSchema,
  type ArchivePlatformTenantRequest,
  type CreatePlatformTenantOfficeRequest,
  type CreatePlatformTenantRequest,
  type DeletePlatformTenantResponse,
  type PaginatedPlatformTenantOfficesResponse,
  type PaginatedPlatformTenantsResponse,
  type PaginationQuery,
  type PlatformSummaryDto,
  type PlatformTenantListItemDto,
  type PlatformTenantOfficeDto,
  type TenantDto,
  type UpdatePlatformTenantRequest,
  type UpdatePlatformTenantStatusRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const DEFAULT_PAGE_SIZE = 100;

/** Platform → tenants. Read: `platform:tenants:read`, write: `platform:tenants:manage`. */
export const platformTenantsApi = {
  /** GET /api/v1/platform/summary (Qrew) */
  summary(signal?: AbortSignal): Promise<PlatformSummaryDto> {
    return apiFetch("/platform/summary", {
      schema: PlatformSummaryDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/platform/tenants?page&pageSize (Qrew) */
  list(
    query: Partial<PaginationQuery> = {},
    signal?: AbortSignal
  ): Promise<PaginatedPlatformTenantsResponse> {
    return apiFetch("/platform/tenants", {
      query: { page: 1, pageSize: DEFAULT_PAGE_SIZE, ...query },
      schema: PaginatedPlatformTenantsResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/platform/tenants -> 201 (proposed) */
  create(body: CreatePlatformTenantRequest): Promise<PlatformTenantListItemDto> {
    return apiFetch("/platform/tenants", {
      method: "POST",
      body,
      schema: PlatformTenantListItemDtoSchema,
    });
  },

  /** PATCH /api/v1/platform/tenants/{tenantId} (proposed) */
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

  /** POST /api/v1/platform/tenants/{tenantId}/archive (proposed) */
  archive(tenantId: string, body: ArchivePlatformTenantRequest): Promise<PlatformTenantListItemDto> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/archive`, {
      method: "POST",
      body,
      schema: PlatformTenantListItemDtoSchema,
    });
  },

  /** DELETE /api/v1/platform/tenants/{tenantId} (proposed) */
  delete(tenantId: string): Promise<DeletePlatformTenantResponse> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}`, {
      method: "DELETE",
      schema: DeletePlatformTenantResponseSchema,
    });
  },

  /** GET /api/v1/platform/tenants/{tenantId}/offices?page&pageSize (Qrew) */
  listOffices(
    tenantId: string,
    query: Partial<PaginationQuery> = {},
    signal?: AbortSignal
  ): Promise<PaginatedPlatformTenantOfficesResponse> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/offices`, {
      query: { page: 1, pageSize: DEFAULT_PAGE_SIZE, ...query },
      schema: PaginatedPlatformTenantOfficesResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/platform/tenants/{tenantId}/offices -> 201 (proposed) */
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
