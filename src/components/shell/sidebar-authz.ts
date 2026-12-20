import type { AccessSnapshotDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import type { OfficeOperatingMode } from "@/lib/office-sections-config";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import { parseRouteFromPathname } from "@/lib/routes";
import type { SidebarConfig, WorkspaceRuntimeContext } from "@/lib/workspace-config";
import type {
  AuthorizedSidebarFooterAction,
  AuthorizedSidebarNavItem,
} from "./SidebarNavSection";

export interface FilterSidebarOptions {
  readonly allowModuleToggle?: boolean;
}

function isModulesRouteItem(href: string): boolean {
  const parsed = parseRouteFromPathname(href);
  return parsed.workspace === "office-config" && parsed.view === "modules";
}

export function filterSidebarItems(
  items: SidebarConfig["items"],
  snapshot: AccessSnapshotDto | null,
  ctx: Pick<WorkspaceRuntimeContext, "tenantId" | "officeId" | "deptId" | "userId">,
  officeMode?: OfficeOperatingMode,
  options?: FilterSidebarOptions
): AuthorizedSidebarNavItem[] {
  if (!snapshot) return items;
  const scopeParams = {
    tenantId: ctx.tenantId,
    officeId: ctx.officeId,
    deptId: ctx.deptId,
    userId: ctx.userId,
    officeMode,
  };
  return items.flatMap((item): AuthorizedSidebarNavItem[] => {
    if (isModulesRouteItem(item.href) && options?.allowModuleToggle !== true) {
      return [];
    }
    const res = evaluateRoutePolicy(item.policy ?? null, snapshot, scopeParams);
    if (res.allowed) return [item];
    if (res.reason === "expired") {
      return [{ ...item, disabledReason: res.reason }];
    }
    return [];
  });
}

export function filterSidebarFooterAction(
  action: SidebarConfig["footerAction"],
  snapshot: AccessSnapshotDto | null,
  ctx: Pick<WorkspaceRuntimeContext, "tenantId" | "officeId" | "deptId" | "userId">
): AuthorizedSidebarFooterAction | null {
  if (!action || !snapshot) return null;
  const res = evaluateRoutePolicy(action.policy ?? null, snapshot, {
    tenantId: ctx.tenantId,
    officeId: ctx.officeId,
    deptId: ctx.deptId,
    userId: ctx.userId,
  });
  if (res.allowed) return action;
  if (res.reason === "not-entitled" || res.reason === "expired") {
    return { ...action, disabledReason: res.reason };
  }
  return null;
}

export function filterSidebarPicker(
  picker: SidebarConfig["picker"],
  snapshot: AccessSnapshotDto | null,
  ctx: Pick<WorkspaceRuntimeContext, "workspace" | "tenantId" | "officeId">,
  store: DataStore
): SidebarConfig["picker"] {
  if (!picker || !snapshot) return picker;
  const overviewPolicy = getRoutePolicy(ctx.workspace, "overview");
  if (!overviewPolicy) return picker;
  const filteredOptions = picker.options.filter((opt) => {
    if (ctx.workspace === "department") {
      return evaluateRoutePolicy(overviewPolicy, snapshot, {
        tenantId: ctx.tenantId,
        officeId: ctx.officeId,
        deptId: opt.value,
      }).allowed;
    }
    const targetOffice = store.getOfficeById(opt.value);
    return evaluateRoutePolicy(overviewPolicy, snapshot, {
      tenantId: targetOffice?.tenantId ?? ctx.tenantId,
      officeId: opt.value,
    }).allowed;
  });
  return { ...picker, options: filteredOptions };
}

export function filterSidebarConfig(
  config: SidebarConfig,
  snapshot: AccessSnapshotDto | null,
  ctx: Pick<WorkspaceRuntimeContext, "workspace" | "tenantId" | "officeId" | "deptId" | "userId">,
  store: DataStore,
  options?: FilterSidebarOptions
) {
  const officeMode = ctx.officeId ? store.getOfficeWorkspaceConfig(ctx.officeId).mode : undefined;
  return {
    items: filterSidebarItems(config.items, snapshot, ctx, officeMode, options),
    footerAction: filterSidebarFooterAction(config.footerAction, snapshot, ctx),
    picker: filterSidebarPicker(config.picker, snapshot, ctx, store),
  };
}
