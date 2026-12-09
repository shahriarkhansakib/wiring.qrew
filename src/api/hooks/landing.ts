import { useQuery } from "@tanstack/react-query";
import { getPlatformLanding, getTenantLanding } from "../endpoints/landing";
import { queryKeys } from "../query-keys";

export function usePlatformLanding() {
  return useQuery({
    queryKey: queryKeys.landing.platform(),
    queryFn: () => getPlatformLanding(),
  });
}

export function useTenantLanding(tenantSlug: string | undefined) {
  return useQuery({
    queryKey: queryKeys.landing.tenant(tenantSlug ?? ""),
    queryFn: () => getTenantLanding(tenantSlug!),
    enabled: Boolean(tenantSlug),
  });
}
