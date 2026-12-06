import {
  PlatformTenantListResponseSchema,
  PlatformTenantOfficeListResponseSchema,
  type PlatformTenantListResponse,
  type PlatformTenantOfficeListResponse,
} from "@/contracts";
import { apiFetch } from "../client";

/** Platform → tenants. Permission for every call here: `platform:tenants:read`. */
export const platformTenantsApi = {
  /** GET /api/v1/platform/tenants (qrew1 route, proposed list-item fields). */
  list(signal?: AbortSignal): Promise<PlatformTenantListResponse> {
    return apiFetch("/platform/tenants", { schema: PlatformTenantListResponseSchema, signal });
  },

  /** GET /api/v1/platform/tenants/{tenantId}/offices (proposed). */
  listOffices(tenantId: string, signal?: AbortSignal): Promise<PlatformTenantOfficeListResponse> {
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/offices`, {
      schema: PlatformTenantOfficeListResponseSchema,
      signal,
    });
  },
};
