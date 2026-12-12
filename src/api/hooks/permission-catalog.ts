"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "../endpoints";
import { buildPermissionCatalog } from "../permission-catalog-view";
import { queryKeys } from "../query-keys";

/** The catalog grouped by scope and module. */
export function usePermissionCatalog() {
  return useQuery({
    queryKey: queryKeys.permissionCatalog.all,
    queryFn: ({ signal }) => api.permissionCatalog.list(signal),
    select: buildPermissionCatalog,
  });
}
