"use client";

import { useQrewStore } from "@/components/providers/StoreProvider";
import { resolveRoute, type RouteResolution, type RouteTarget } from "@/lib/route-resolver";

/**
 * Resolves a route against the browser's data. `null` means "not known yet": the server and the
 * first client render only hold the seed data, so a record created in this browser must not be
 * reported missing before saved data has loaded.
 */
export function useRouteResolution(target: RouteTarget): RouteResolution | null {
  const { store, version } = useQrewStore();
  const resolution = resolveRoute(store.data, target);
  if (!resolution.found && version === 0) return null;
  return resolution;
}
