import { isApiError } from "@/api";
import type { OfficeWithRoleDto, TenantPortalAccessContextDto } from "@/contracts";
import { resolveLanding, type LandingOfficeItem } from "@/lib/landing";

export type TenantWorkspaceState =
  | { kind: "loading" }
  | { kind: "redirect"; to: string }
  | { kind: "chooser"; showTenantDashboard: boolean; offices: LandingOfficeItem[] }
  | { kind: "no-access" }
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
  access: Query<Pick<TenantPortalAccessContextDto, "entryScope" | "membership" | "tenant">>,
  offices: Query<
    readonly Pick<
      OfficeWithRoleDto,
      "id" | "slug" | "name" | "status" | "assignmentStatus" | "effectiveRoleName" | "effectiveRoleKey" | "permissions"
    >[]
  >,
): TenantWorkspaceState {
  if (access.error) return errorState(access.error);
  if (!access.data) return { kind: "loading" };
  if (offices.error) return errorState(offices.error);
  if (!offices.data) return { kind: "loading" };

  const resolution = resolveLanding({
    entry: "tenant-portal",
    tenantSlug,
    accessContext: access.data,
    offices: offices.data,
  });

  if (resolution.kind === "route") {
    return { kind: "redirect", to: resolution.path };
  }
  if (resolution.kind === "chooser") {
    return {
      kind: "chooser",
      showTenantDashboard: resolution.showTenantDashboard,
      offices: resolution.offices,
    };
  }
  return { kind: "no-access" };
}
