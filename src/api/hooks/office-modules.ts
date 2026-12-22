"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeModules(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: officeKeys.modules.all(tenantId, officeId),
    queryFn: ({ signal }) => api.office.modules.listOfficeModules(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}
