export type OfficeConfigHrefResolver = (tenantSlug: string, officeSlug: string) => string | null;
export type TenantConfigHrefResolver = (tenantSlug: string) => string | null;

export const resolveAdminOfficeConfigHref: OfficeConfigHrefResolver = () => null;
export const resolveAdminTenantConfigHref: TenantConfigHrefResolver = () => null;
