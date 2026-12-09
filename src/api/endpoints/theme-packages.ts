import {
  TenantThemePackageDtoSchema,
  type TenantThemePackageDto,
  type UpdateTenantThemePackageRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function themePackagePath(tenantId: string): string {
  return `/super-admin/tenants/${encodeURIComponent(tenantId)}/theme-package`;
}

/** Super Admin → Theme Packages. Permission: `platform:themes:manage` (Qrew team only). */
export const themePackagesApi = {
  /** GET /api/v1/super-admin/tenants/{tenantId}/theme-package */
  get(tenantId: string, signal?: AbortSignal): Promise<TenantThemePackageDto> {
    return apiFetch(themePackagePath(tenantId), {
      schema: TenantThemePackageDtoSchema,
      signal,
    });
  },

  /** PUT /api/v1/super-admin/tenants/{tenantId}/theme-package */
  update(
    tenantId: string,
    body: UpdateTenantThemePackageRequest
  ): Promise<TenantThemePackageDto> {
    return apiFetch(themePackagePath(tenantId), {
      method: "PUT",
      body,
      schema: TenantThemePackageDtoSchema,
    });
  },

  /** POST /api/v1/super-admin/tenants/{tenantId}/theme-package/reset */
  reset(tenantId: string): Promise<TenantThemePackageDto> {
    return apiFetch(`${themePackagePath(tenantId)}/reset`, {
      method: "POST",
      schema: TenantThemePackageDtoSchema,
    });
  },
};
