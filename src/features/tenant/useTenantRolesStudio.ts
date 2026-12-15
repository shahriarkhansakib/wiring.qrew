"use client";

import { useMemo, useState } from "react";
import {
  isApiError,
  useAttachTenantMemberCustomRole,
  useCreateTenantRole,
  useDeleteTenantRole,
  useDetachTenantMemberCustomRole,
  usePermissionCatalog,
  useTenantMembers,
  useTenantRoles,
  useTenantWorkspaceOffices,
  useUpdateTenantMembershipRole,
  useUpdateTenantRole,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { PermissionCatalogItemDto, RoleDto } from "@/contracts";
import {
  draftFromRole,
  EMPTY_ROLE_DRAFT,
  flattenCatalogPermissions,
  groupPermissionsByCategory,
  mapTenantRoleMutationError,
  resolveRoleColor,
  roleColor,
  sameSet,
  slugifyRoleKey,
  triggerCatalogJsonDownload,
  type EditorTab,
  type RoleDraft,
  type RoleScope,
  type TenantRoleFieldErrors,
} from "./role-studio-utils";
import { useTerms } from "@/lib/terms";

export { mapTenantRoleMutationError, type TenantRoleFieldErrors };

export function useTenantRolesStudio(tenantId: string) {
  const terms = useTerms();
  const { confirmDialog, showToast } = useUiFeedback();
  const tenantScope = useMemo(() => ({ type: "tenant" as const, tenantId }), [tenantId]);
  const canCreate = useCan("tenant.role.create", tenantScope).allowed;
  const canUpdate = useCan("tenant.role.update", tenantScope).allowed;
  const canGrantPermissions = useCan("tenant.role.grant_permission", tenantScope).allowed;
  const canDelete = useCan("tenant.role.delete", tenantScope).allowed;
  const canAssignRoles = useCan("tenant.member.assign_role", tenantScope).allowed;

  const rolesQuery = useTenantRoles(tenantId);
  const officesQuery = useTenantWorkspaceOffices(tenantId);
  const membersQuery = useTenantMembers(tenantId);
  const catalogQuery = usePermissionCatalog();

  const createRole = useCreateTenantRole(tenantId);
  const updateRole = useUpdateTenantRole(tenantId);
  const deleteRole = useDeleteTenantRole(tenantId);
  const updateMemberBaseRole = useUpdateTenantMembershipRole(tenantId);
  const attachCustomRole = useAttachTenantMemberCustomRole(tenantId);
  const detachCustomRole = useDetachTenantMemberCustomRole(tenantId);

  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const offices = useMemo(() => officesQuery.data ?? [], [officesQuery.data]);
  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data]);
  const catalogItems = useMemo(() => flattenCatalogPermissions(catalogQuery.data), [catalogQuery.data]);
  const defaultRole = useMemo(() => roles.find((r) => !r.isSystem) ?? roles[0] ?? null, [roles]);

  const [roleSearch, setRoleSearch] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [activeTab, setActiveTab] = useState<EditorTab>("display");
  const [draft, setDraft] = useState<RoleDraft>(EMPTY_ROLE_DRAFT);
  const [keyTouched, setKeyTouched] = useState(false);
  const [permFilter, setPermFilter] = useState("");
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<TenantRoleFieldErrors>({});

  const selectedRole = useMemo(
    () => (isCreating ? null : roles.find((r) => r.id === selectedRoleId) ?? defaultRole),
    [isCreating, roles, selectedRoleId, defaultRole]
  );

  const effectiveDraft = useMemo(() => {
    if (isCreating) return draft;
    if (!selectedRole) return EMPTY_ROLE_DRAFT;
    return selectedRoleId === selectedRole.id ? draft : draftFromRole(selectedRole);
  }, [isCreating, selectedRole, selectedRoleId, draft]);

  const isReadOnly = selectedRole?.isSystem ?? false;
  const editorScope: RoleScope = selectedRole
    ? selectedRole.scopeType === "office"
      ? "office"
      : "tenant"
    : effectiveDraft.scopeType;

  const isDirty = useMemo(() => {
    if (isCreating) return true;
    if (!selectedRole || selectedRole.isSystem) return false;
    return (
      effectiveDraft.name.trim() !== selectedRole.name ||
      !sameSet(effectiveDraft.permissions, selectedRole.permissions)
    );
  }, [isCreating, selectedRole, effectiveDraft]);

  const filteredRoles = useMemo(() => {
    const q = roleSearch.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (role) =>
        role.name.toLowerCase().includes(q) ||
        role.key.toLowerCase().includes(q) ||
        role.scopeType.toLowerCase().includes(q)
    );
  }, [roles, roleSearch]);

  const selectedSet = useMemo(() => new Set(effectiveDraft.permissions), [effectiveDraft.permissions]);

  const permissionGroups = useMemo(
    () => groupPermissionsByCategory(catalogItems, editorScope, permFilter, showSelectedOnly, selectedSet),
    [catalogItems, editorScope, permFilter, showSelectedOnly, selectedSet]
  );

  const isSubmitting =
    createRole.isPending ||
    updateRole.isPending ||
    deleteRole.isPending ||
    updateMemberBaseRole.isPending ||
    attachCustomRole.isPending ||
    detachCustomRole.isPending;

  function clearErrors() {
    setFormError(null);
    setFieldErrors({});
  }

  function runWithUnsavedGuard(action: () => void) {
    if (!isDirty || isReadOnly) {
      action();
      return;
    }
    confirmDialog({
      title: "Discard unsaved changes?",
      message: "You have unsaved changes on the current role. Discard them and continue?",
      confirmText: "Discard",
      confirmClass: "btn-danger",
      onConfirm: action,
    });
  }

  function selectRole(role: RoleDto) {
    if (role.id === selectedRole?.id && !isCreating) return;
    runWithUnsavedGuard(() => {
      clearErrors();
      setIsCreating(false);
      setSelectedRoleId(role.id);
      setDraft(draftFromRole(role));
      setConfirmDelete(false);
      setPermFilter("");
    });
  }

  function startCreate() {
    if (isCreating || !canCreate) return;
    runWithUnsavedGuard(() => {
      clearErrors();
      setIsCreating(true);
      setSelectedRoleId(null);
      setDraft(EMPTY_ROLE_DRAFT);
      setKeyTouched(false);
      setActiveTab("display");
      setConfirmDelete(false);
      setPermFilter("");
    });
  }

  function duplicateRole(role: RoleDto) {
    if (!canCreate) return;
    runWithUnsavedGuard(() => {
      clearErrors();
      const baseDraft = draftFromRole(role);
      setIsCreating(true);
      setSelectedRoleId(null);
      setDraft({
        ...baseDraft,
        name: `${role.name} Copy`,
        key: slugifyRoleKey(`${role.key}-copy`),
      });
      setKeyTouched(false);
      setActiveTab("display");
      setConfirmDelete(false);
      setPermFilter("");
    });
  }

  function cancelCreate() {
    clearErrors();
    setIsCreating(false);
    setSelectedRoleId(defaultRole?.id ?? null);
    setDraft(defaultRole ? draftFromRole(defaultRole) : EMPTY_ROLE_DRAFT);
  }

  function resetDraft() {
    clearErrors();
    if (selectedRole) setDraft(draftFromRole(selectedRole));
  }

  function handleDraftChange(updater: (prev: RoleDraft) => RoleDraft) {
    setDraft((prev) =>
      updater(
        isCreating || !selectedRole || selectedRoleId === selectedRole.id
          ? prev
          : draftFromRole(selectedRole)
      )
    );
  }

  function setRolePermissions(next: readonly string[]) {
    handleDraftChange((prev) => ({ ...prev, permissions: next }));
  }

  function togglePermission(key: string) {
    setRolePermissions(
      effectiveDraft.permissions.includes(key)
        ? effectiveDraft.permissions.filter((item) => item !== key)
        : [...effectiveDraft.permissions, key]
    );
  }

  function setGroup(items: readonly PermissionCatalogItemDto[], enabled: boolean) {
    const keys = items.map((p) => p.key);
    if (enabled) {
      setRolePermissions([...new Set([...effectiveDraft.permissions, ...keys])]);
    } else {
      const remove = new Set(keys);
      setRolePermissions(effectiveDraft.permissions.filter((k) => !remove.has(k)));
    }
  }

  function toggleGroupCollapsed(category: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  async function handleCreateRole() {
    clearErrors();
    try {
      const created = await createRole.mutateAsync({
        name: effectiveDraft.name,
        key: effectiveDraft.key,
        scopeType: effectiveDraft.scopeType,
        ...(effectiveDraft.scopeType === "office" && effectiveDraft.officeId
          ? { officeId: effectiveDraft.officeId }
          : {}),
        permissions: [...effectiveDraft.permissions],
      });
      setSelectedRoleId(created.id);
      setDraft(draftFromRole(created));
      setIsCreating(false);
      showToast(`Custom role "${created.name}" created.`, "success");
    } catch (error) {
      const mapped = mapTenantRoleMutationError(error, "Unable to create custom role.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
      if (mapped.fieldErrors.permissions && !mapped.fieldErrors.name && !mapped.fieldErrors.key) {
        setActiveTab("permissions");
      } else {
        setActiveTab("display");
      }
    }
  }

  async function handleSaveEdit() {
    if (!selectedRole) return;
    clearErrors();
    try {
      const nameChanged = effectiveDraft.name.trim() !== selectedRole.name;
      const permsChanged = !sameSet(effectiveDraft.permissions, selectedRole.permissions);
      const updated = await updateRole.mutateAsync({
        roleId: selectedRole.id,
        body: {
          ...(nameChanged ? { name: effectiveDraft.name } : {}),
          ...(permsChanged ? { permissions: [...effectiveDraft.permissions] } : {}),
        },
      });
      setDraft(draftFromRole(updated));
      showToast(`Custom role "${updated.name}" updated.`, "success");
    } catch (error) {
      if (isApiError(error) && error.status === 404) {
        setSelectedRoleId(null);
        showToast("This role no longer exists.", "danger");
        return;
      }
      const mapped = mapTenantRoleMutationError(error, "Unable to update role.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
      if (mapped.fieldErrors.permissions) setActiveTab("permissions");
      else if (mapped.fieldErrors.name) setActiveTab("display");
    }
  }

  async function handleDeleteRole() {
    if (!selectedRole || selectedRole.isSystem) return;
    clearErrors();
    const deletedName = selectedRole.name;
    try {
      await deleteRole.mutateAsync(selectedRole.id);
      setConfirmDelete(false);
      setSelectedRoleId(null);
      setDraft(EMPTY_ROLE_DRAFT);
      showToast(`Custom role "${deletedName}" deleted.`, "success");
    } catch (error) {
      setConfirmDelete(false);
      if (isApiError(error) && error.status === 404) {
        setSelectedRoleId(null);
        showToast("This role was already deleted.", "danger");
        return;
      }
      const mapped = mapTenantRoleMutationError(error, "Unable to delete role.");
      setFormError(mapped.formError);
    }
  }

  async function handleUpdateMemberBaseRole(membershipId: string, roleId: string) {
    clearErrors();
    try {
      await updateMemberBaseRole.mutateAsync({ membershipId, body: { roleId } });
      showToast(`Updated ${terms.member} role.`, "success");
    } catch (error) {
      const mapped = mapTenantRoleMutationError(error, `Unable to update ${terms.member} role.`);
      setFormError(mapped.formError);
    }
  }

  async function handleAttachCustomRole(membershipId: string, roleId: string) {
    clearErrors();
    try {
      await attachCustomRole.mutateAsync({ membershipId, body: { roleId } });
      showToast(`Attached custom role to ${terms.member}.`, "success");
    } catch (error) {
      const mapped = mapTenantRoleMutationError(error, "Unable to attach custom role.");
      setFormError(mapped.formError);
    }
  }

  async function handleDetachCustomRole(membershipId: string, roleId: string) {
    clearErrors();
    try {
      await detachCustomRole.mutateAsync({ membershipId, roleId });
      showToast(`Detached custom role from ${terms.member}.`, "success");
    } catch (error) {
      const mapped = mapTenantRoleMutationError(error, "Unable to detach custom role.");
      setFormError(mapped.formError);
    }
  }

  function handleExportCatalogJson() {
    triggerCatalogJsonDownload(catalogItems);
    showToast(`Exported ${catalogItems.length} catalog permissions.`, "success");
  }

  const headerName = isCreating
    ? effectiveDraft.name.trim() || "New role"
    : selectedRole?.name ?? "Select a role";
  const headerColor = isCreating
    ? roleColor(effectiveDraft.key || effectiveDraft.name || "new")
    : selectedRole
      ? resolveRoleColor(selectedRole)
      : roleColor("new");

  return {
    rolesQuery, catalogQuery, roles, offices, members, catalogItems, filteredRoles, selectedRole,
    effectiveDraft, isCreating, canCreate, canUpdate, canGrantPermissions, canDelete, canAssignRoles,
    activeTab, keyTouched, permFilter, showSelectedOnly, collapsedGroups, confirmDelete, formError,
    fieldErrors, isReadOnly, editorScope, isDirty, selectedSet, permissionGroups, isSubmitting,
    headerName, headerColor, roleSearch, setRoleSearch, setActiveTab, setConfirmDelete, setKeyTouched,
    setPermFilter, setShowSelectedOnly, selectRole, startCreate, duplicateRole, cancelCreate,
    resetDraft, handleDraftChange, setRolePermissions, togglePermission, setGroup,
    toggleGroupCollapsed, handleCreateRole, handleSaveEdit, handleDeleteRole,
    handleUpdateMemberBaseRole, handleAttachCustomRole, handleDetachCustomRole,
    handleExportCatalogJson,
  };
}
