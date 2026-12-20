import { useOfficeModules } from "@/api";
import type { AccessSnapshotDto } from "@/contracts";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import type { WorkspaceRuntimeContext } from "@/lib/workspace-config";

/** Returns whether the `office-config` Modules page is enabled for the active office. */
export function useSidebarModuleToggle(
  ctx: Pick<WorkspaceRuntimeContext, "workspace" | "tenantId" | "officeId">,
  snapshot: AccessSnapshotDto | null
): boolean {
  const canAccessModules =
    ctx.workspace === "office-config" &&
    Boolean(ctx.tenantId && ctx.officeId) &&
    evaluateRoutePolicy(getRoutePolicy("office-config", "modules"), snapshot, {
      tenantId: ctx.tenantId,
      officeId: ctx.officeId,
    }).allowed;

  const modulesQuery = useOfficeModules(
    canAccessModules ? ctx.tenantId : "",
    canAccessModules ? ctx.officeId : ""
  );
  return modulesQuery.data?.allowModuleToggle ?? false;
}
