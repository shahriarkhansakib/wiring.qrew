import { isApiError } from "@/api";
import type { OfficeWithRoleDto, TenantPortalAccessContextDto } from "@/contracts";
import { canOpenTenantOverview, openableOffices } from "@/lib/member-landing";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";

export type TenantWorkspaceState =
  | { kind: "loading" }
  | { kind: "redirect"; to: string }
  | { kind: "none" }
  | { kind: "error"; message: string };

interface Query<T> {
  data: T | undefined;
  error: unknown;
}

function errorState(error: unknown): TenantWorkspaceState {
  // 401 is handled by the view, which sends the visitor to tenant sign-in.
  if (isApiError(error) && error.status === 401) return { kind: "loading" };
  return {
    kind: "error",
    message: error instanceof Error ? error.message : "Something went wrong.",
  };
}

/** What `/t/{slug}/workspace` shows for the session's access context and offices. */
export function resolveTenantWorkspaceState(
  tenantSlug: string,
  access: Query<Pick<TenantPortalAccessContextDto, "entryScope" | "membership">>,
  offices: Query<readonly Pick<OfficeWithRoleDto, "slug" | "status">[]>,
): TenantWorkspaceState {
  if (access.error) return errorState(access.error);
  if (!access.data) return { kind: "loading" };
  if (canOpenTenantOverview(access.data)) {
    return { kind: "redirect", to: routes.tenant(tenantSlug as TenantSlug, "overview") };
  }
  if (offices.error) return errorState(offices.error);
  if (!offices.data) return { kind: "loading" };
  const [office] = openableOffices(offices.data);
  if (!office) return { kind: "none" };
  return {
    kind: "redirect",
    to: routes.office(tenantSlug as TenantSlug, office.slug as OfficeSlug),
  };
}
