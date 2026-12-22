import { API_MODE, type ApiMode } from "@/api/config";
import type { TenantPortalAccessContextDto } from "@/contracts";
import { defaultOfficeView } from "./http-route-availability";
import { ROUTE_POLICIES } from "./route-policies";
import { routes } from "./routes";
import type { OfficeSlug, TenantSlug } from "./slugs";

/** The `http` office views, dashboard first, then most common staff jobs. */
const HTTP_OFFICE_VIEWS = ["dashboard", "orders", "products", "inventory", "clients"] as const;

/** All office views (including mock-only views), dashboard first. */
const ALL_OFFICE_VIEWS = [
  "dashboard",
  "orders",
  "products",
  "inventory",
  "clients",
  "suppliers",
  "files",
  "financials",
  "staffs",
] as const;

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

/**
 * Whether a `my-offices` row is one the person is assigned to. Only those open: a row the list
 * holds for a tenant permission (`assignmentStatus: null`) has no office pages behind it.
 */
export function isAssignedOffice(office: { assignmentStatus?: string | null }): boolean {
  return office.assignmentStatus === undefined || office.assignmentStatus === "active";
}

/** The active offices the person belongs to, in the order the API returned them. */
export function openableOffices<T extends { status: string; assignmentStatus?: string | null }>(
  offices: readonly T[],
): T[] {
  return offices.filter((office) => office.status === "active" && isAssignedOffice(office));
}

/**
 * Picks the first office view the member's permissions allow (dashboard first, then readable
 * views), or `null` when permissions are known and none of the candidate views are allowed.
 * When `office.permissions` is omitted (`undefined`), falls back to `defaultOfficeView(mode)`.
 */
export function resolveOfficeHomeView(
  office: { permissions?: readonly string[] },
  mode: ApiMode = API_MODE,
): string | null {
  if (office.permissions === undefined) {
    return defaultOfficeView(mode);
  }
  const candidates = mode === "http" ? HTTP_OFFICE_VIEWS : ALL_OFFICE_VIEWS;
  const matched = candidates.find((name) => {
    const policy = ROUTE_POLICIES.office?.[name];
    return (
      policy?.kind === "permission" &&
      policy.permissions.some((key) => office.permissions!.includes(key))
    );
  });
  return matched ?? null;
}

/**
 * Where an office opens for this member: the dashboard when `office.dashboard` passes,
 * otherwise the first view their office permissions allow, otherwise the tenant workspace
 * no-access state (`/t/{slug}/workspace`) so nobody lands on a 403.
 */
export function officeHomePath(
  tenantSlug: string,
  office: { slug: string; permissions?: readonly string[] },
  mode: ApiMode = API_MODE,
): string {
  const view = resolveOfficeHomeView(office, mode);
  if (view === null) {
    return routes.tenantWorkspace(tenantSlug);
  }
  return routes.office(tenantSlug as TenantSlug, office.slug as OfficeSlug, view);
}
