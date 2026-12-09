import {
  PermissionCatalogDtoSchema,
  type PermissionCatalogDto,
  type PermissionCatalogQuery,
} from "@/contracts";
import { apiFetch } from "../client";

const CATALOG_PATH = "/permission-catalog";

/**
 * Shared Permission Catalog API (read-only).
 * Used by Super Admin (`/super-admin/permission-catalog`) plus Tenant (#74) and Office (#77) role studios.
 */
export const permissionCatalogApi = {
  /** GET /api/v1/permission-catalog */
  get(query: PermissionCatalogQuery = {}, signal?: AbortSignal): Promise<PermissionCatalogDto> {
    return apiFetch(CATALOG_PATH, {
      query,
      schema: PermissionCatalogDtoSchema,
      signal,
    });
  },
};
