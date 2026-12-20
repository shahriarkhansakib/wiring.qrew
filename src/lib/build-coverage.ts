import { HTTP_ALLOWED_VIEWS } from "./http-route-availability";
import { ROUTE_POLICIES } from "./route-policies";
import { WORKSPACE_BLANK_TITLES } from "./routes";
import { terms } from "./terms";
import type { WorkspaceId } from "./types";

export type ViewBuildStatus = "live" | "under-construction";

export interface BuildCoverageEntry {
  id: string;
  workspace: WorkspaceId;
  workspaceLabel: string;
  view: string;
  viewLabel: string;
  route: string;
  concreteHref: string | null;
  status: ViewBuildStatus;
}

/**
 * Known alias keys in `ROUTE_POLICIES` mapped to their canonical `${workspace}/${view}` key
 * so the coverage table displays one clean row per screen while remaining complete against
 * `ROUTE_POLICIES`.
 */
export const ROUTE_VIEW_ALIASES: Readonly<Record<string, string>> = {
  "platform/templates-defaults": "platform/template-defaults",
  "platform/audit-logs": "platform/audit-log",
  "super-admin/platform-setting": "super-admin/platform-settings",
  "super-admin/theme-customization": "super-admin/theme-settings",
  "tenant-super-admin/settings": "tenant-super-admin/setting",
  "office/overview": "office/dashboard",
  "office/staff": "office/staffs",
  "office-admin/staff": "office-admin/staffs-management",
  "office-admin/roles-permissions": "office-admin/roles",
  "office-config/roles": "office-config/roles-permissions",
  "office-config/custom-fields": "office-config/fields",
  "office-config/qrewflow": "office-config/workflows",
};

export function resolveCanonicalCoverageKey(workspace: WorkspaceId, view: string): string {
  const key = `${workspace}/${view}`;
  return ROUTE_VIEW_ALIASES[key] ?? key;
}

export function isViewLive(
  workspace: WorkspaceId,
  view: string,
  isProfile: boolean = false,
  allowedViews: Readonly<Partial<Record<WorkspaceId, readonly string[]>>> = HTTP_ALLOWED_VIEWS
): boolean {
  if (isProfile || view === "profile") return true;
  return allowedViews[workspace]?.includes(view) ?? false;
}

export function isViewUnderConstruction(
  workspace: WorkspaceId,
  view: string,
  isProfile: boolean = false,
  allowedViews: Readonly<Partial<Record<WorkspaceId, readonly string[]>>> = HTTP_ALLOWED_VIEWS
): boolean {
  if (isProfile || view === "profile") return false;
  if (workspace === "landing" || workspace === "tenant-landing" || workspace === "docs") {
    return false;
  }
  return !isViewLive(workspace, view, false, allowedViews);
}

function getWorkspaceLabel(workspace: WorkspaceId): string {
  switch (workspace) {
    case "qrew-account":
      return "Qrew Account";
    case "platform":
      return "Platform Admin";
    case "super-admin":
      return "Super Admin";
    case "tenant":
      return `${terms.Tenant} Workspace`;
    case "tenant-super-admin":
      return `${terms.Tenant} Super Admin`;
    case "office":
      return `${terms.Office} Workspace`;
    case "office-admin":
      return `${terms.Office} Admin`;
    case "office-config":
      return `${terms.Office} Config`;
    case "department":
      return "Department";
    case "member":
      return terms.Member;
    default:
      return workspace;
  }
}

function formatSlugTitle(view: string): string {
  const lastSegment = view.split("/").pop() ?? view;
  return lastSegment
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function getViewLabel(workspace: WorkspaceId, view: string): string {
  const blankTitle = WORKSPACE_BLANK_TITLES[workspace]?.[view];
  if (blankTitle) return blankTitle;

  const customTitles: Record<string, string> = {
    "qrew-account/hub": "Account Hub",
    "platform/tenants": `All ${terms.Tenants}`,
    "platform/archive": "Archive",
    "platform/plans-entitlements": "Plans and Entitlements",
    "platform/coverage": "Build coverage",
    "platform/tenant-config": `${terms.Tenant} Config`,
    "platform/office-config": `${terms.Office} Config`,
    "super-admin/platform-access": "Platform Access",
    "super-admin/permission-catalog": "Permission Catalog",
    "super-admin/platform-settings": "Platform Settings",
    "super-admin/theme-settings": "Theme Settings",
    "tenant/overview": "Overview",
    "tenant/offices": terms.Offices,
    "tenant/members": terms.Members,
    "tenant/roles": "Roles",
    "office-config/fields": "Custom Fields",
    "office-config/modules": "Modules",
    "office-config/workflows": "Workflows",
    "office-config/invoice-templates": "Invoice Templates",
    "department/overview": "Overview",
    "department/members": terms.Members,
    "department/queue": "Queue",
    "member/overview": "Overview",
  };

  const key = `${workspace}/${view}`;
  return customTitles[key] ?? formatSlugTitle(view);
}

function getRoutePattern(
  workspace: WorkspaceId,
  view: string
): { route: string; concreteHref: string | null } {
  switch (workspace) {
    case "qrew-account": {
      const route = `/account/${view}`;
      return { route, concreteHref: route };
    }
    case "platform": {
      if (view === "tenant-config") {
        return { route: "/platform/tenants/[tenantSlug]/config", concreteHref: null };
      }
      if (view === "office-config") {
        return {
          route: "/platform/tenants/[tenantSlug]/offices/[officeSlug]/config",
          concreteHref: null,
        };
      }
      const route = `/platform/${view}`;
      return { route, concreteHref: route };
    }
    case "super-admin": {
      const route = `/super-admin/${view}`;
      return { route, concreteHref: route };
    }
    case "tenant":
      return { route: `/tenant/[tenantSlug]/${view}`, concreteHref: null };
    case "tenant-super-admin":
      return { route: `/tenant-super-admin/[tenantSlug]/${view}`, concreteHref: null };
    case "office":
      return { route: `/office/[tenantSlug]/[officeSlug]/${view}`, concreteHref: null };
    case "office-admin":
      return { route: `/office-admin/[tenantSlug]/[officeSlug]/${view}`, concreteHref: null };
    case "office-config":
      return { route: `/office-config/[tenantSlug]/[officeSlug]/${view}`, concreteHref: null };
    case "department":
      return { route: `/department/[deptId]/${view}`, concreteHref: null };
    case "member":
      return { route: `/member/[userId]/${view}`, concreteHref: null };
    default:
      return { route: `/${workspace}/${view}`, concreteHref: null };
  }
}

export function getBuildCoverageEntries(
  allowedViews: Readonly<Partial<Record<WorkspaceId, readonly string[]>>> = HTTP_ALLOWED_VIEWS
): BuildCoverageEntry[] {
  const entries: BuildCoverageEntry[] = [];

  for (const [rawWorkspace, policies] of Object.entries(ROUTE_POLICIES)) {
    const workspace = rawWorkspace as WorkspaceId;
    if (!policies || workspace === "docs") continue;

    for (const view of Object.keys(policies)) {
      const key = `${workspace}/${view}`;
      if (ROUTE_VIEW_ALIASES[key]) continue;

      const { route, concreteHref } = getRoutePattern(workspace, view);
      const status: ViewBuildStatus = isViewLive(workspace, view, false, allowedViews)
        ? "live"
        : "under-construction";

      entries.push({
        id: key,
        workspace,
        workspaceLabel: getWorkspaceLabel(workspace),
        view,
        viewLabel: getViewLabel(workspace, view),
        route,
        concreteHref,
        status,
      });
    }
  }

  return entries;
}
