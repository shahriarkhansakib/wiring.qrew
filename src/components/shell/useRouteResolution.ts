"use client";

import { API_MODE, useMyOffices, useTenantPortalSummary } from "@/api";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { resolveRoute, type RouteResolution, type RouteTarget } from "@/lib/route-resolver";
import { resolveHttpRoute } from "./http-shell-data";

/**
 * `http` mode: slugs resolve through `GET /t/{slug}` and the session's own offices (`my-offices`,
 * which staff may read; `GET /offices` needs `office:list`), never through the browser's demo store. The shell and the route views call this with the same target, so
 * TanStack Query serves both from one request.
 */
export function useHttpRouteOutcome(target: RouteTarget) {
  const portal = useTenantPortalSummary(target.tenantSlug ?? "");
  const tenantId = portal.data?.id ?? "";
  const offices = useMyOffices(target.officeSlug !== undefined ? tenantId : "");
  const outcome = resolveHttpRoute(target, {
    portal: target.tenantSlug !== undefined ? portal : undefined,
    offices: target.officeSlug !== undefined ? offices : undefined,
  });
  return { outcome, portal, offices };
}

function useHttpRouteResolution(target: RouteTarget): RouteResolution | null {
  const { outcome } = useHttpRouteOutcome(target);
  return outcome.kind === "resolved" ? outcome.resolution : null;
}

/**
 * Resolves a route against the browser's data. `null` means "not known yet": the server and the
 * first client render only hold the seed data, so a record created in this browser must not be
 * reported missing before saved data has loaded.
 */
function useMockRouteResolution(target: RouteTarget): RouteResolution | null {
  const { store, version } = useQrewStore();
  const resolution = resolveRoute(store.data, target);
  if (!resolution.found && version === 0) return null;
  return resolution;
}

export const useRouteResolution: (target: RouteTarget) => RouteResolution | null =
  API_MODE === "http" ? useHttpRouteResolution : useMockRouteResolution;
