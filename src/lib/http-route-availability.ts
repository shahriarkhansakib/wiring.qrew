import { API_MODE, type ApiMode } from "@/api/config";
import type { WorkspaceId } from "./types";

/**
 * In `http` mode only the views that call a real Qrew endpoint are reachable. Everything else,
 * including any workspace or view added later, is denied by the route guard and hidden from
 * navigation until someone adds it here on purpose. `mock` and `hybrid` allow everything.
 *
 * Not allowed yet (no Qrew endpoint): `platform` overview and audit-log (Qrew's audit endpoint is
 * tenant-scoped), legacy `office-config` page-config editors, and all other workspaces and views.
 */
export const HTTP_ALLOWED_VIEWS: Readonly<Partial<Record<WorkspaceId, readonly string[]>>> = {
  "qrew-account": ["hub", "tenants"],
  platform: ["tenants"],
  tenant: ["overview", "offices", "members", "roles"],
  // `clients` is only the commerce Customers screen (e-commerce offices); logistics Clients has
  // no Qrew endpoint. `customers` is accepted as an alias.
  // `dashboard` and `overview` are deliberately absent: they have no Qrew endpoint, so
  // `defaultOfficeView()` sends http mode to `orders` instead.
  office: ["products", "inventory", "orders", "customers", "clients"],
  "office-config": ["roles", "roles-permissions", "fields", "custom-fields", "modules"],
};

/**
 * The office workspace's landing view: `orders` in `http` mode (the dashboard has no Qrew
 * endpoint, so it is not allow-listed), `dashboard` otherwise. Use it for office default routes,
 * Home links and back links instead of a literal view name.
 */
export function defaultOfficeView(mode: ApiMode = API_MODE): string {
  return mode === "http" ? "orders" : "dashboard";
}

export function isRouteAvailableInMode(
  workspace: WorkspaceId,
  view: string,
  mode: ApiMode = API_MODE,
  isProfile: boolean = false
): boolean {
  if (mode !== "http") return true;
  if (isProfile || view === "profile") return true;
  return HTTP_ALLOWED_VIEWS[workspace]?.includes(view) ?? false;
}

export function defaultHttpWorkspaceView(workspace: WorkspaceId): string | null {
  switch (workspace) {
    case "qrew-account":
      return "hub";
    case "platform":
      return "tenants";
    case "tenant":
      return "overview";
    case "office":
      return defaultOfficeView("http");
    case "office-config":
      return "roles";
    default:
      return null;
  }
}

/**
 * In `http` mode, a view that is not in `HTTP_ALLOWED_VIEWS` redirects to its workspace's default
 * view instead of showing a 403 permission denial. Returns `null` when the view is allowed,
 * outside `http` mode, or when the workspace has no http default route / required slugs.
 */
export function resolveHttpDisallowedViewRedirect(
  workspace: WorkspaceId,
  view: string,
  params: { tenantSlug?: string; officeSlug?: string },
  mode: ApiMode = API_MODE,
  isProfile: boolean = false
): string | null {
  if (mode !== "http") return null;
  if (isRouteAvailableInMode(workspace, view, mode, isProfile)) return null;
  const targetView = defaultHttpWorkspaceView(workspace);
  if (!targetView) return null;

  switch (workspace) {
    case "qrew-account":
      return `/account/${targetView}`;
    case "platform":
      return `/platform/${targetView}`;
    case "tenant":
      return params.tenantSlug
        ? `/tenant/${encodeURIComponent(params.tenantSlug)}/${targetView}`
        : null;
    case "office":
      return params.tenantSlug && params.officeSlug
        ? `/office/${encodeURIComponent(params.tenantSlug)}/${encodeURIComponent(params.officeSlug)}/${targetView}`
        : null;
    case "office-config":
      return params.tenantSlug && params.officeSlug
        ? `/office-config/${encodeURIComponent(params.tenantSlug)}/${encodeURIComponent(params.officeSlug)}/${targetView}`
        : null;
    default:
      return null;
  }
}
