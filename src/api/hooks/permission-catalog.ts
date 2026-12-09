"use client";

import { useQuery } from "@tanstack/react-query";
import type { PermissionCatalogQuery } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function usePermissionCatalog(query: PermissionCatalogQuery = {}) {
  return useQuery({
    queryKey: queryKeys.permissionCatalog.list(query),
    queryFn: ({ signal }) => api.permissionCatalog.get(query, signal),
  });
}
