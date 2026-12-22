import type { OfficeWithRoleDto, TenantPortalAccessContextDto } from "@/contracts";
import { canOpenTenantOverview, officeHomePath, openableOffices } from "@/lib/member-landing";
import { routes } from "@/lib/routes";
import type { TenantSlug } from "@/lib/slugs";
import { terms } from "@/lib/terms";

export interface TenantAccessLink {
  href: string;
  label: string;
}

/**
 * The workspaces a 403 page may offer. The office the visitor was just denied is listed too: its
 * default view can differ from the denied one.
 */
export function tenantAccessLinks({
  tenantSlug,
  officeSlug,
  access,
  offices = [],
}: {
  tenantSlug: string;
  officeSlug?: string;
  access?: Pick<
    TenantPortalAccessContextDto,
    "entryScope" | "membership" | "canReturnToUniversalHub"
  >;
  offices?: readonly Pick<OfficeWithRoleDto, "name" | "slug" | "status" | "permissions" | "assignmentStatus">[];
}): TenantAccessLink[] {
  const slug = tenantSlug as TenantSlug;
  const links: TenantAccessLink[] = openableOffices(offices).map((office) => ({
    href: officeHomePath(tenantSlug, office),
    label: office.slug === officeSlug ? `Back to ${office.name}` : `Open ${office.name}`,
  }));
  if (access && canOpenTenantOverview(access)) {
    links.push({ href: routes.tenant(slug, "overview"), label: `Open ${terms.tenant} overview` });
  }
  if (access?.canReturnToUniversalHub) {
    links.push({ href: routes.landing(), label: "Go to the Qrew home page" });
  }
  return links;
}
