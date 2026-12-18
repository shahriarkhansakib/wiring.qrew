import { useQuery } from "@tanstack/react-query";
import { getPlatformLanding, getTenantLanding } from "../endpoints/landing";
import { queryKeys } from "../query-keys";

export function usePlatformLanding(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.landing.platform(),
    queryFn: () => getPlatformLanding(),
    enabled: options?.enabled ?? true,
  });
}

export function useTenantLanding(
  tenantSlug: string | undefined,
  options?: { enabled?: boolean },
) {
  const normalized = tenantSlug?.trim().toLowerCase() ?? "";
  return useQuery({
    queryKey: queryKeys.landing.tenant(normalized),
    queryFn: () => getTenantLanding(normalized),
    enabled: normalized.length > 0 && (options?.enabled ?? true),
  });
}
