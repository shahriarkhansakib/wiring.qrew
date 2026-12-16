import { API_MODE, type ApiMode } from "@/api/config";
import type { TenantPortalAccessContextDto } from "@/contracts";
import { ROUTE_POLICIES } from "./route-policies";
import { routes } from "./routes";
import type { OfficeSlug, TenantSlug } from "./slugs";

/** The `http` office views, dashboard first, then most common staff jobs. */
const HTTP_OFFICE_VIEWS = ["dashboard", "orders", "products", "inventory", "clients"] as const;

/**
 * Whether a tenant portal session may land on, or be offered, the tenant overview. Office-scoped
 * members never do, and neither does anyone without a tenant permission that opens it.
 */
export function canOpenTenantOverview(
  context: Pick<TenantPortalAccessContextDto, "entryScope" | "membership">,
): boolean {
  if (context.entryScope === "office") return false;
  const policy = ROUTE_POLICIES.tenant?.overview;
  if (policy?.kind !== "permission") return false;
  return policy.permissions.some((key) => context.membership.permissions.includes(key));
}

/** The active offices of a `my-offices` response, in the order the API returned them. */
export function openableOffices<T extends { status: string }>(offices: readonly T[]): T[] {
  return offices.filter((office) => office.status === "active");
}

/**
 * Where an office opens for this member: in `http` mode the first view their office permissions
 * allow, so a role without orders does not land on a 403. Otherwise the default office view.
 */
export function officeHomePath(
  tenantSlug: string,
  office: { slug: string; permissions?: readonly string[] },
  mode: ApiMode = API_MODE,
): string {
  const view =
    mode === "http"
      ? HTTP_OFFICE_VIEWS.find((name) => {
          const policy = ROUTE_POLICIES.office?.[name];
          return (
            policy?.kind === "permission" &&
            policy.permissions.some((key) => office.permissions?.includes(key))
          );
        })
      : undefined;
  return routes.office(tenantSlug as TenantSlug, office.slug as OfficeSlug, view);
}
