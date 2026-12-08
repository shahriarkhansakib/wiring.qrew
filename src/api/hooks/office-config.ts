"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeConfig(officeId: string) {
  return useQuery({
    queryKey: officeKeys.config.detail(officeId),
    queryFn: ({ signal }) => api.office.config.get(officeId, signal),
    enabled: Boolean(officeId),
  });
}
