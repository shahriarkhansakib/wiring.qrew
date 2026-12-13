import { API_MODE, type ApiMode } from "@/api/config";
import type { WorkspaceId } from "./types";

/**
 * Workspaces with no Qrew backend yet. In `http` mode they are hidden from navigation and
 * denied at the route guard (the code stays for `mock` and `hybrid` design work).
 */
const HTTP_UNAVAILABLE_WORKSPACES: ReadonlySet<WorkspaceId> = new Set<WorkspaceId>([
  "super-admin", // includes theme packages and platform settings
  "department",
  "member",
  "docs",
]);

/** Views inside an otherwise available workspace that have no Qrew backend yet. */
const HTTP_UNAVAILABLE_VIEWS: Readonly<Partial<Record<WorkspaceId, ReadonlySet<string>>>> = {
  platform: new Set(["plans-entitlements"]),
  office: new Set(["suppliers", "reviews"]),
  "office-config": new Set([
    "qrewflow",
    "workflows",
    "invoice-templates",
    "suppliers-config",
    "reviews-config",
  ]),
};

export function isRouteAvailableInMode(
  workspace: WorkspaceId,
  view: string,
  mode: ApiMode = API_MODE
): boolean {
  if (mode !== "http") return true;
  if (HTTP_UNAVAILABLE_WORKSPACES.has(workspace)) return false;
  return !HTTP_UNAVAILABLE_VIEWS[workspace]?.has(view);
}
