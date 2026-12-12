import { PermissionCatalogItemDtoSchema, type PermissionCatalogItemDto } from "@/contracts";
import { apiFetch } from "../client";

/**
 * Qrew's permission catalog (read-only).
 * Used by Super Admin (`/super-admin/permission-catalog`) plus the Tenant and Office role studios.
 */
export const permissionCatalogApi = {
  /** GET /api/v1/permissions */
  list(signal?: AbortSignal): Promise<PermissionCatalogItemDto[]> {
    return apiFetch("/permissions", { schema: PermissionCatalogItemDtoSchema.array(), signal });
  },
};
