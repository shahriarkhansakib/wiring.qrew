import type { API_MODE } from "@/api/config";
import type { AccessSnapshotDto, OfficeWithRoleDto } from "@/contracts";
import { officeHomePath, openableOffices, resolveOfficeHomeView } from "./member-landing";
import { evaluateRoutePolicy, getRoutePolicy } from "./route-policies";
import { routes } from "./routes";
import type { TenantSlug } from "./slugs";

export interface InterfaceSwitchTargets {
  tenantHref: string;
  offices: { id: string; name: string; slug: string; href: string }[];
}

/**
 * The two sides of a tenant a person can switch between: the tenant interface (from a tenant role)
 * and the office workspace (from their office assignments). `null` unless they have both.
 */
export function resolveInterfaceSwitch({
  snapshot,
  tenantId,
  tenantSlug,
  offices,
  mode,
}: {
  snapshot: AccessSnapshotDto | null;
  tenantId: string;
  tenantSlug: string;
  offices: readonly Pick<
    OfficeWithRoleDto,
    "id" | "name" | "slug" | "status" | "assignmentStatus" | "permissions"
  >[];
  mode?: typeof API_MODE;
}): InterfaceSwitchTargets | null {
  const hasTenantRole = snapshot?.grants.some(
    (grant) =>
      grant.scope.type === "tenant" && grant.scope.tenantId.toLowerCase() === tenantId.toLowerCase()
  );
  const overview = getRoutePolicy("tenant", "overview");
  if (!hasTenantRole || !overview) return null;
  if (!evaluateRoutePolicy(overview, snapshot, { tenantId }).allowed) return null;

  const officeTargets = openableOffices(offices)
    .filter((office) => resolveOfficeHomeView(office, mode) !== null)
    .map((office) => ({
      id: office.id,
      name: office.name,
      slug: office.slug,
      href: officeHomePath(tenantSlug, office, mode),
    }));
  if (officeTargets.length === 0) return null;

  return {
    tenantHref: routes.tenant(tenantSlug as TenantSlug, "overview"),
    offices: officeTargets,
  };
}
