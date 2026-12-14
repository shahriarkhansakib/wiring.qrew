import type { TenantPortalAccessContextDto } from "@/contracts";
import { ROUTE_POLICIES } from "./route-policies";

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
