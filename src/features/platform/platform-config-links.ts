import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";

export function resolveAdminOfficeConfigHref(tenantSlug: string, officeSlug: string): string {
  return routes.platformOfficeConfig(tenantSlug as TenantSlug, officeSlug as OfficeSlug);
}

export function resolveAdminTenantConfigHref(tenantSlug: string): string {
  return routes.platformTenantConfig(tenantSlug as TenantSlug);
}
