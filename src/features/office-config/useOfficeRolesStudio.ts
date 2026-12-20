"use client";

import { useMemo, useState } from "react";
import {
  isApiError,
  useDeleteOfficeRole,
  useMyOffices,
  useOfficeConfigSettings,
  useOfficeRoles,
  usePermissionCatalog,
  useUpdateOfficeConfigSettings,
  useUpdateOfficeRole,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { PermissionCatalogItemDto } from "@/contracts";
import {
  extractOfficeCatalogCategories,
  filterOfficeCatalogCategories,
  mapOfficeRoleApiError,
  togglePermissionKeys,
} from "./office-roles-helpers";
import { useTerms } from "@/lib/terms";

export function useOfficeRolesStudio(tenantId: string, officeId: string) {
  const terms = useTerms();
  const { showToast, confirmDialog } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canCreate = useCan("office.role.create", officeScope).allowed;
  const canUpdate = useCan("office.role.update", officeScope).allowed;
  const canGrantPermissions = useCan("office.role.grant_permission", officeScope).allowed;
  const canDelete = useCan("office.role.delete", officeScope).allowed;
  const canToggleAdminRoleManagement = useCan("office.settings.update", officeScope, {
    requiredModule: "office_config",
  }).allowed;

  const rolesQuery = useOfficeRoles(tenantId, officeId);
  const tenantOfficesQuery = useMyOffices(tenantId);
  const catalogQuery = usePermissionCatalog();
  const configSettingsQuery = useOfficeConfigSettings(
    canToggleAdminRoleManagement ? tenantId : "",
    canToggleAdminRoleManagement ? officeId : ""
  );

  const updateRole = useUpdateOfficeRole(tenantId, officeId);
  const deleteRole = useDeleteOfficeRole(tenantId, officeId);
  const updateConfigSettings = useUpdateOfficeConfigSettings(tenantId, officeId);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [permissionsError, setPermissionsError] = useState<string | null>(null);
  const [configSettingsError, setConfigSettingsError] = useState<string | null>(null);

  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);

  const officeName = useMemo(() => {
    const fromList = (tenantOfficesQuery.data ?? []).find((o) => o.id === officeId)?.name;
    return fromList ?? officeId;
  }, [tenantOfficesQuery.data, officeId]);

  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  const isRoleReadOnly = Boolean(activeRole?.isSystem) || !canGrantPermissions;

  const categories = useMemo(
    () => extractOfficeCatalogCategories(catalogQuery.data),
    [catalogQuery.data]
  );

  const filteredCategories = useMemo(
    () => filterOfficeCatalogCategories(categories, searchQuery),
    [categories, searchQuery]
  );

  const allVisiblePerms = useMemo(
    () => filteredCategories.flatMap((c) => c.visible),
    [filteredCategories]
  );

  const grantedKeys = useMemo(() => activeRole?.permissions ?? [], [activeRole]);
  const grantedSet = useMemo(() => new Set(grantedKeys), [grantedKeys]);

  const allVisibleGranted = useMemo(
    () =>
      allVisiblePerms.length > 0 &&
      allVisiblePerms.every((p) => grantedSet.has(p.key)),
    [allVisiblePerms, grantedSet]
  );

  const isMutating = updateRole.isPending || deleteRole.isPending;

  function reportError(error: unknown, fallback: string) {
    const mapped = mapOfficeRoleApiError(error, fallback);
    if (mapped.fieldErrors.permissions) {
      setPermissionsError(mapped.fieldErrors.permissions);
      showToast(mapped.fieldErrors.permissions, "danger");
      return;
    }
    const message =
      mapped.formError ??
      mapped.fieldErrors.name ??
      mapped.fieldErrors.key ??
      (isApiError(error) ? error.message : fallback);
    setActionError(message);
    showToast(message, "danger");
  }

  async function savePermissions(nextPermissions: string[]) {
    if (!activeRole || activeRole.isSystem) return;
    setActionError(null);
    setPermissionsError(null);
    try {
      await updateRole.mutateAsync({
        roleId: activeRole.id,
        body: { permissions: nextPermissions },
      });
    } catch (error) {
      reportError(error, "Unable to update permissions.");
    }
  }

  async function togglePermission(perm: PermissionCatalogItemDto) {
    if (!activeRole || isRoleReadOnly) return;
    const currentlyGranted = grantedSet.has(perm.key);
    const next = togglePermissionKeys(activeRole.permissions, [perm], !currentlyGranted);
    await savePermissions(next);
  }

  async function toggleGroup(perms: readonly PermissionCatalogItemDto[], grantAll: boolean) {
    if (!activeRole || isRoleReadOnly) return;
    const next = togglePermissionKeys(activeRole.permissions, perms, grantAll);
    await savePermissions(next);
  }

  async function toggleAllVisible() {
    await toggleGroup(allVisiblePerms, !allVisibleGranted);
  }

  function handleDeleteRole() {
    if (!activeRole || activeRole.isSystem || !canDelete) return;
    confirmDialog({
      title: `Delete "${activeRole.name}"?`,
      message: "Custom roles cannot be recovered once deleted.",
      confirmText: "Delete Role",
      confirmClass: "btn-danger",
      onConfirm: async () => {
        setActionError(null);
        setPermissionsError(null);
        try {
          await deleteRole.mutateAsync(activeRole.id);
          setSelectedRoleId(null);
          showToast(`Deleted "${activeRole.name}"`, "success");
        } catch (error) {
          reportError(error, "Unable to delete role.");
        }
      },
    });
  }

  async function toggleAdminRoleManagement(nextEnabled: boolean) {
    if (!canToggleAdminRoleManagement) return;
    setConfigSettingsError(null);
    try {
      await updateConfigSettings.mutateAsync({ officeAdminRoleManagement: nextEnabled });
      showToast(
        nextEnabled
          ? `${terms.Office} Admin role management enabled`
          : `${terms.Office} Admin role management disabled`,
        "success"
      );
    } catch (error) {
      const msg = isApiError(error)
        ? error.message
        : "Unable to update role management setting.";
      setConfigSettingsError(msg);
      showToast(msg, "danger");
    }
  }

  return {
    rolesQuery,
    catalogQuery,
    configSettingsQuery,
    officeName,
    roles,
    activeRole,
    searchQuery,
    filteredCategories,
    allVisiblePerms,
    allVisibleGranted,
    grantedSet,
    actionError,
    permissionsError,
    configSettingsError,
    isRoleReadOnly,
    canCreate,
    canUpdate,
    canGrantPermissions,
    canDelete,
    canToggleAdminRoleManagement,
    officeAdminRoleManagement: configSettingsQuery.data?.officeAdminRoleManagement ?? false,
    isUpdatingConfigSettings: updateConfigSettings.isPending,
    isMutating,
    setSelectedRoleId: (roleId: string | null) => {
      setActionError(null);
      setPermissionsError(null);
      setSelectedRoleId(roleId);
    },
    setSearchQuery,
    togglePermission,
    toggleGroup,
    toggleAllVisible,
    handleDeleteRole,
    toggleAdminRoleManagement,
  };
}
