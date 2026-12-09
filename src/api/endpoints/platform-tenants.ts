import {
  DeletePlatformTenantResponseSchema,
  PlatformTenantListItemDtoSchema,
  PlatformTenantListResponseSchema,
  PlatformTenantOfficeDtoSchema,
  PlatformTenantOfficeListResponseSchema,
  type ArchivePlatformTenantRequest,
  type CreatePlatformTenantOfficeRequest,
  type CreatePlatformTenantRequest,
  type DeletePlatformTenantResponse,
  type PlatformTenantListItemDto,
  type PlatformTenantListResponse,
  type PlatformTenantOfficeDto,
  type PlatformTenantOfficeListResponse,
  type UpdatePlatformTenantRequest,
} from "@/contracts";
import { apiFetch } from "../client";

/** Platform → tenants. Read: `platform:tenants:read`, write: `platform:tenants:manage`. */
export const platformTenantsApi = {
  /** GET /api/v1/platform/tenants (qrew1 route, proposed list-item fields). */
  list(signal?: AbortSignal): Promise<PlatformTenantListResponse> {
    return apiFetch("/platform/tenants", { schema: PlatformTenantListResponseSchema, signal });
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
