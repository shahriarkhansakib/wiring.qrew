import { API_MODE, type ApiMode } from "@/api/config";
import type { WorkspaceId } from "./types";

/**
 * In `http` mode only the views that call a real Qrew endpoint are reachable. Everything else,
 * including any workspace or view added later, is denied by the route guard and hidden from
 * navigation until someone adds it here on purpose. `mock` and `hybrid` allow everything.
 */
export const HTTP_ALLOWED_VIEWS: Readonly<Partial<Record<WorkspaceId, readonly string[]>>> = {
  "qrew-account": ["hub"],
  platform: ["overview", "tenants", "coverage", "tenant-config", "office-config", "office-module-config"],
  tenant: ["overview", "offices", "members", "roles"],
  // `clients` is only the commerce Customers screen (e-commerce offices); logistics Clients has
  // no Qrew endpoint. `customers` is accepted as an alias.
  office: [
    "dashboard",
    "overview",
    "products",
    "inventory",
    "orders",
    "customers",
    "clients",
    "financials",
    "wallets",
    "requisitions",
    "expenses",
    "finances",
    "files",
    "invoices",
  ],
  "office-config": [
    "overview",
    "roles",
    "roles-permissions",
    "clients-config",
    "customers-config",
    "products-config",
    "inventory-config",
    "orders-config",
    "finances-config",
    "invoices-config",
    "suppliers-config",
    "channels-config",
    "ops-files-config",
    "files-config",
    "workspace-tasks-config",
    "wallets-config",
    "expenses-config",
  ],
  "office-admin": ["overview", "staffs-management", "staff", "roles", "roles-permissions", "invoice-templates"],
};

/**
 * The office workspace's landing view (`dashboard` in every mode, backed by Qrew's
 * `/tenants/{tenantId}/offices/{officeId}/summary` endpoint).
 */
export function defaultOfficeView(mode: ApiMode = API_MODE): string {
  void mode;
  return "dashboard";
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
      return "overview";
    case "tenant":
      return "overview";
    case "office":
      return defaultOfficeView("http");
    case "office-config":
      return "overview";
    case "office-admin":
      return "overview";
    default:
      return null;
  }
}

/** Office Config pages that were removed: an old link lands on the overview. */
const RETIRED_OFFICE_CONFIG_VIEWS: ReadonlySet<string> = new Set(["modules", "fields", "custom-fields"]);

/**
 * Where an old URL of a removed or moved page leads, in every mode. Invoice Templates moved to
 * Office Admin. Returns `null` for a current view, or without both slugs.
 */
export function resolveRetiredViewRedirect(
  workspace: WorkspaceId,
  view: string,
  params: { tenantSlug?: string; officeSlug?: string }
): string | null {
  if (workspace !== "office-config" || !params.tenantSlug || !params.officeSlug) return null;
  const office = `${encodeURIComponent(params.tenantSlug)}/${encodeURIComponent(params.officeSlug)}`;
  if (view === "invoice-templates") return `/office-admin/${office}/invoice-templates`;
  return RETIRED_OFFICE_CONFIG_VIEWS.has(view) ? `/office-config/${office}/overview` : null;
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
    case "office-admin":
      return params.tenantSlug && params.officeSlug
        ? `/office-admin/${encodeURIComponent(params.tenantSlug)}/${encodeURIComponent(params.officeSlug)}/${targetView}`
        : null;
    default:
      return null;
  }
}
