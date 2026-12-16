"use client";

import { useMemo, useState } from "react";
import {
  isApiError,
  useAssignOfficeMember,
  useAttachOfficeCustomRole,
  useDeleteOfficeRole,
  useDetachOfficeCustomRole,
  useOfficeMembers,
  useOfficeRoles,
  usePermissionCatalog,
  useTenantMembers,
  useMyOffices,
  useUpdateOfficeAssignment,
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

export type OfficeRoleTab = "permissions" | "members";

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
  const canAddMember = useCan("office.member.add", officeScope).allowed;
  const canAssignRole = useCan("office.member.assign_role", officeScope).allowed;
  const canRemoveMember = useCan("office.member.remove", officeScope).allowed;

  const rolesQuery = useOfficeRoles(tenantId, officeId);
  const membersQuery = useOfficeMembers(tenantId, officeId);
  const tenantMembersQuery = useTenantMembers(tenantId);
  const tenantOfficesQuery = useMyOffices(tenantId);
  const catalogQuery = usePermissionCatalog();

  const updateRole = useUpdateOfficeRole(tenantId, officeId);
  const deleteRole = useDeleteOfficeRole(tenantId, officeId);
  const assignMember = useAssignOfficeMember(tenantId, officeId);
  const updateAssignment = useUpdateOfficeAssignment(tenantId, officeId);
  const attachCustomRole = useAttachOfficeCustomRole(tenantId, officeId);
  const detachCustomRole = useDetachOfficeCustomRole(tenantId, officeId);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OfficeRoleTab>("permissions");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [permissionsError, setPermissionsError] = useState<string | null>(null);

  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const assignments = useMemo(
    () => (membersQuery.data ?? []).filter((a) => a.status === "active"),
    [membersQuery.data]
  );

  const officeName = useMemo(() => {
    const fromAssignment = assignments[0]?.officeName;
    if (fromAssignment) return fromAssignment;
    const fromList = (tenantOfficesQuery.data ?? []).find((o) => o.id === officeId)?.name;
    return fromList ?? officeId;
  }, [assignments, tenantOfficesQuery.data, officeId]);

  const eligibleTenantMembers = useMemo(() => {
    const assignedUserIds = new Set(assignments.map((a) => a.userId).filter(Boolean));
    const assignedMembershipIds = new Set(assignments.map((a) => a.membershipId));
    return (tenantMembersQuery.data ?? []).filter(
      (tm) =>
        tm.status === "active" &&
        !assignedMembershipIds.has(tm.id) &&
        !(tm.userId && assignedUserIds.has(tm.userId))
    );
  }, [assignments, tenantMembersQuery.data]);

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

  const roleAssignments = useMemo(() => {
    if (!activeRole) return [];
    return assignments.filter(
      (a) =>
        a.roleId === activeRole.id ||
        a.customRoles.some((cr) => cr.id === activeRole.id)
    );
  }, [assignments, activeRole]);

  const resolvedCandidateId = useMemo(
    () =>
      eligibleTenantMembers.some((tm) => tm.id === selectedCandidateId)
        ? selectedCandidateId
        : (eligibleTenantMembers[0]?.id ?? ""),
    [eligibleTenantMembers, selectedCandidateId]
  );

  const isMutating =
    updateRole.isPending ||
    deleteRole.isPending ||
    assignMember.isPending ||
    updateAssignment.isPending ||
    attachCustomRole.isPending ||
    detachCustomRole.isPending;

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

  async function handleAssignCandidate() {
    if (!activeRole || !resolvedCandidateId || !canAddMember) return;
    setActionError(null);
    try {
      await assignMember.mutateAsync({
        membershipId: resolvedCandidateId,
        roleId: activeRole.id,
      });
      showToast(`Assigned ${terms.member} to ${activeRole.name}`, "success");
    } catch (error) {
      reportError(error, `Could not assign ${terms.member}.`);
    }
  }

  async function handleReassignMember(assignmentId: string, roleId: string) {
    setActionError(null);
    try {
      await updateAssignment.mutateAsync({ assignmentId, body: { roleId } });
      showToast(`Updated staff ${terms.member} role.`, "success");
    } catch (error) {
      reportError(error, `Could not update ${terms.member} role.`);
    }
  }

  async function handleRevokeAssignment(assignmentId: string) {
    setActionError(null);
    try {
      await updateAssignment.mutateAsync({ assignmentId, body: { status: "revoked" } });
      showToast(`Removed staff ${terms.member} from ${terms.office}.`, "success");
    } catch (error) {
      reportError(error, `Could not remove staff ${terms.member}.`);
    }
  }

  async function handleAttachCustomRole(assignmentId: string, roleId: string) {
    setActionError(null);
    try {
      await attachCustomRole.mutateAsync({ assignmentId, body: { roleId } });
      showToast(`Attached custom role to staff ${terms.member}.`, "success");
    } catch (error) {
      reportError(error, "Could not attach custom role.");
    }
  }

  async function handleDetachCustomRole(assignmentId: string, roleId: string) {
    setActionError(null);
    try {
      await detachCustomRole.mutateAsync({ assignmentId, roleId });
      showToast(`Detached custom role from staff ${terms.member}.`, "success");
    } catch (error) {
      reportError(error, "Could not detach custom role.");
    }
  }

  return {
    rolesQuery,
    membersQuery,
    catalogQuery,
    officeName,
    roles,
    assignments,
    eligibleTenantMembers,
    activeRole,
    activeTab,
    searchQuery,
    filteredCategories,
    allVisiblePerms,
    allVisibleGranted,
    grantedSet,
    roleAssignments,
    resolvedCandidateId,
    actionError,
    permissionsError,
    isRoleReadOnly,
    canCreate,
    canUpdate,
    canGrantPermissions,
    canDelete,
    canAddMember,
    canAssignRole,
    canRemoveMember,
    isMutating,
    setSelectedRoleId: (roleId: string | null) => {
      setActionError(null);
      setPermissionsError(null);
      setSelectedRoleId(roleId);
    },
    setActiveTab,
    setSearchQuery,
    setSelectedCandidateId,
    togglePermission,
    toggleGroup,
    toggleAllVisible,
    handleDeleteRole,
    handleAssignCandidate,
    handleReassignMember,
    handleRevokeAssignment,
    handleAttachCustomRole,
    handleDetachCustomRole,
  };
}
