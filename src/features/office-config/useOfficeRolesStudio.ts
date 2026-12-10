"use client";

import { useMemo, useState } from "react";
import {
  isApiError,
  useAssignOfficeRoleMember,
  useDeleteOfficeRole,
  useDuplicateOfficeRole,
  useOfficeRoles,
  usePermissionCatalog,
  useRemoveOfficeRoleMember,
  useResetOfficeRole,
  useUpdateOfficeRole,
  useUpdateOfficeRoleMember,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  applyCatalogPermissionToggle,
  isCatalogPermissionGranted,
  type PermissionAccessType,
  type PermissionCatalogItemDto,
} from "@/contracts";
import {
  extractOfficeCatalogCategories,
  filterOfficeCatalogCategories,
} from "./office-roles-helpers";

export type OfficeRoleTab = "permissions" | "members";

export function useOfficeRolesStudio(officeId: string) {
  const { showToast, confirmDialog } = useUiFeedback();
  const rolesQuery = useOfficeRoles(officeId);
  const catalogQuery = usePermissionCatalog({ scope: "office" });

  const updateRole = useUpdateOfficeRole(officeId);
  const duplicateRole = useDuplicateOfficeRole(officeId);
  const resetRole = useResetOfficeRole(officeId);
  const deleteRole = useDeleteOfficeRole(officeId);
  const assignMember = useAssignOfficeRoleMember(officeId);
  const updateMember = useUpdateOfficeRoleMember(officeId);
  const removeMember = useRemoveOfficeRoleMember(officeId);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OfficeRoleTab>("permissions");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTypes, setActiveTypes] = useState<ReadonlySet<PermissionAccessType>>(new Set());
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const office = rolesQuery.data?.office ?? null;
  const roles = useMemo(() => rolesQuery.data?.roles ?? [], [rolesQuery.data]);
  const staff = useMemo(() => rolesQuery.data?.staff ?? [], [rolesQuery.data]);
  const eligibleTenantMembers = useMemo(
    () => rolesQuery.data?.eligibleTenantMembers ?? [],
    [rolesQuery.data]
  );

  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  const categories = useMemo(
    () => extractOfficeCatalogCategories(catalogQuery.data),
    [catalogQuery.data]
  );

  const filteredCategories = useMemo(
    () => filterOfficeCatalogCategories(categories, searchQuery, activeTypes),
    [categories, searchQuery, activeTypes]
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
      allVisiblePerms.every((p) => isCatalogPermissionGranted(p, grantedSet)),
    [allVisiblePerms, grantedSet]
  );

  const roleStaffMembers = useMemo(() => {
    if (!activeRole) return [];
    return staff.filter((s) => s.officeRole === activeRole.name);
  }, [staff, activeRole]);

  const resolvedCandidateId = useMemo(
    () =>
      eligibleTenantMembers.some((tm) => tm.userId === selectedCandidateId)
        ? selectedCandidateId
        : eligibleTenantMembers[0]?.userId ?? "",
    [eligibleTenantMembers, selectedCandidateId]
  );

  const isMutating =
    updateRole.isPending ||
    duplicateRole.isPending ||
    resetRole.isPending ||
    deleteRole.isPending ||
    assignMember.isPending ||
    updateMember.isPending ||
    removeMember.isPending;

  function reportError(error: unknown, fallback: string) {
    const message = isApiError(error)
      ? error.message
      : error instanceof Error
        ? error.message
        : fallback;
    setActionError(message);
    showToast(message, "danger");
  }

  function toggleAccessType(type: PermissionAccessType) {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }

  async function savePermissions(nextPermissions: string[]) {
    if (!activeRole) return;
    setActionError(null);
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
    if (!activeRole) return;
    const currentlyGranted = isCatalogPermissionGranted(perm, grantedSet);
    const next = applyCatalogPermissionToggle(activeRole.permissions, [perm], !currentlyGranted);
    await savePermissions(next);
  }

  async function toggleGroup(perms: readonly PermissionCatalogItemDto[], grantAll: boolean) {
    if (!activeRole) return;
    const next = applyCatalogPermissionToggle(activeRole.permissions, perms, grantAll);
    await savePermissions(next);
  }

  async function toggleAllVisible() {
    await toggleGroup(allVisiblePerms, !allVisibleGranted);
  }

  async function handleDuplicateRole() {
    if (!activeRole) return;
    setActionError(null);
    try {
      const copy = await duplicateRole.mutateAsync(activeRole.id);
      setSelectedRoleId(copy.id);
      showToast(`Duplicated as "${copy.name}"`, "success");
    } catch (error) {
      reportError(error, "Unable to duplicate role.");
    }
  }

  function handleResetRole() {
    if (!activeRole || !activeRole.isSystem) return;
    confirmDialog({
      title: `Reset ${activeRole.name} to defaults?`,
      message:
        "This will restore the factory default permissions, description, and color for this system role.",
      confirmText: "Reset Role",
      confirmClass: "btn-primary",
      onConfirm: async () => {
        setActionError(null);
        try {
          await resetRole.mutateAsync(activeRole.id);
          showToast(`Reset "${activeRole.name}" to factory defaults.`, "success");
        } catch (error) {
          reportError(error, "Unable to reset role.");
        }
      },
    });
  }

  function handleDeleteRole() {
    if (!activeRole || activeRole.isSystem) return;
    confirmDialog({
      title: `Delete "${activeRole.name}"?`,
      message: "Custom roles cannot be recovered once deleted.",
      confirmText: "Delete Role",
      confirmClass: "btn-danger",
      onConfirm: async () => {
        setActionError(null);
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

  async function handleAssignCandidate() {
    if (!activeRole || !resolvedCandidateId) return;
    setActionError(null);
    try {
      await assignMember.mutateAsync({
        userId: resolvedCandidateId,
        roleId: activeRole.id,
      });
      showToast(`Assigned member to ${activeRole.name}`, "success");
    } catch (error) {
      reportError(error, "Could not assign member.");
    }
  }

  async function handleReassignMember(userId: string, roleId: string) {
    setActionError(null);
    try {
      await updateMember.mutateAsync({ userId, body: { roleId } });
      showToast("Updated staff member role.", "success");
    } catch (error) {
      reportError(error, "Could not update member role.");
    }
  }

  async function handleRemoveMember(userId: string) {
    setActionError(null);
    try {
      await removeMember.mutateAsync(userId);
      showToast("Removed staff member from office.", "success");
    } catch (error) {
      reportError(error, "Could not remove staff member.");
    }
  }

  return {
    rolesQuery,
    catalogQuery,
    office,
    roles,
    staff,
    eligibleTenantMembers,
    activeRole,
    activeTab,
    searchQuery,
    activeTypes,
    filteredCategories,
    allVisiblePerms,
    allVisibleGranted,
    grantedSet,
    roleStaffMembers,
    resolvedCandidateId,
    actionError,
    isMutating,
    setSelectedRoleId,
    setActiveTab,
    setSearchQuery,
    setSelectedCandidateId,
    toggleAccessType,
    togglePermission,
    toggleGroup,
    toggleAllVisible,
    handleDuplicateRole,
    handleResetRole,
    handleDeleteRole,
    handleAssignCandidate,
    handleReassignMember,
    handleRemoveMember,
  };
}
