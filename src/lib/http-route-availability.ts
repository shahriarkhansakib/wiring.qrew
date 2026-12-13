import { API_MODE, type ApiMode } from "@/api/config";
import type { WorkspaceId } from "./types";

/**
 * In `http` mode only the views that call a real Qrew endpoint are reachable. Everything else,
 * including any workspace or view added later, is denied by the route guard and hidden from
 * navigation until someone adds it here on purpose. `mock` and `hybrid` allow everything.
 *
 * Not allowed yet (no Qrew endpoint): `platform` overview and audit-log (Qrew's audit endpoint is
 * tenant-scoped), `office-config` field editors (#141), and all other workspaces and views.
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
  "office-config": ["roles", "roles-permissions"],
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
