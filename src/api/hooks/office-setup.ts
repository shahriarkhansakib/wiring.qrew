"use client";

/** Reads of an office setup screen that come from a different route for the platform team. */
import { useQuery } from "@tanstack/react-query";
import type { CustomFieldEntity } from "@/contracts";
import { api } from "../endpoints";
import { listPlatformOfficeRolePermissions } from "../endpoints/office-roles";
import { buildPermissionCatalog } from "../permission-catalog-view";
import { queryKeys } from "../query-keys";
import { setupQueryKey, useSetupScope } from "../setup-scope";
import { useCommerceFieldDefinitions } from "./commerce-products";
import { usePlatformFieldDefinitions } from "./module-config";
import { useTenantOffices } from "./platform-tenants";
import { useMyOffices, useTenantWorkspaceOffices } from "./tenant-workspace";

export function useSetupFieldDefinitions(
  tenantId: string,
  officeId: string,
  entity: CustomFieldEntity
) {
  const platform = useSetupScope() === "platform";
  const own = useCommerceFieldDefinitions(platform ? "" : tenantId, officeId, entity);
  const mirrored = usePlatformFieldDefinitions(tenantId, officeId, entity, { enabled: platform });
  return platform ? mirrored : own;
}

/** The permissions an office role may hold, grouped by module. */
export function useRolePermissionCatalog(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useQuery({
    queryKey:
      scope === "platform"
        ? setupQueryKey(scope, ["tenants", tenantId, "offices", officeId, "role-permissions"])
        : queryKeys.permissionCatalog.all,
    queryFn: ({ signal }) =>
      scope === "platform"
        ? listPlatformOfficeRolePermissions(tenantId, officeId, signal)
        : api.permissionCatalog.list(signal),
    select: buildPermissionCatalog,
  });
}

/** The office's name, or `""` until it is known. */
export function useSetupOfficeName(tenantId: string, officeId: string): string {
  const platform = useSetupScope() === "platform";
  const mine = useMyOffices(platform ? "" : tenantId);
  const own = mine.data?.find((office) => office.id === officeId);
  // Someone configuring an office they are not assigned to.
  const all = useTenantWorkspaceOffices(!platform && mine.data && !own ? tenantId : "");
  const byTenant = useTenantOffices(platform && tenantId ? [tenantId] : []);
  const offices = platform ? byTenant[tenantId]?.data?.items : all.data;
  return own?.name ?? offices?.find((office) => office.id === officeId)?.name ?? "";
}
