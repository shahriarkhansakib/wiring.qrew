import type { PublicHostDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { getTenantDomainsState, toTenantBrandDto } from "../platform-domains-state";

/** The demo client address: open `http://app.sst.localhost:3000` to see a branded company page. */
export const MOCK_CLIENT_HOSTNAME = "app.sst.localhost";
const MOCK_CLIENT_TENANT_SLUG = "sst";

/**
 * Which tenant a client address belongs to: an active domain from the platform's Domains &
 * branding tab, or the demo address. The brand is the one saved on that tab.
 */
export function lookupMockHost(db: DataStore, hostname: string): PublicHostDto | null {
  for (const tenant of db.getTenants()) {
    const state = getTenantDomainsState(db, tenant);
    const domain = state.domains.find((d) => d.status === "active" && d.hostname === hostname);
    const isDemo = hostname === MOCK_CLIENT_HOSTNAME && tenant.slug === MOCK_CLIENT_TENANT_SLUG;
    if (!domain && !isDemo) continue;

    const primary = state.domains.find((d) => d.status === "active" && d.isPrimary);
    return {
      hostname,
      tenantSlug: tenant.slug,
      brand: toTenantBrandDto(tenant, state),
      primaryHost: isDemo ? hostname : (primary?.hostname ?? null),
      isPrimary: isDemo || Boolean(domain?.isPrimary),
    };
  }
  return null;
}
