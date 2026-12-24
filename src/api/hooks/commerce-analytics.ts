"use client";

import { useQuery } from "@tanstack/react-query";
import type { CommerceAnalyticsQuery } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useCommerceAnalytics(
  tenantId: string,
  officeId: string,
  query: Partial<CommerceAnalyticsQuery> = {},
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.commerce.analytics(tenantId, officeId, query),
    queryFn: ({ signal }) => api.commerce.getAnalytics(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}
