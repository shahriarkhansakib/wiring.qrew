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
  // `clients` is the Customers view in e-commerce mode.
  office: ["dashboard", "overview", "products", "inventory", "orders", "customers", "clients"],
  "office-config": ["roles", "roles-permissions"],
};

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
