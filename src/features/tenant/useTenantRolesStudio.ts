"use client";

import { useMemo, useState } from "react";
import {
  isApiError,
  useCreateTenantRole,
  useDeleteTenantRole,
  usePermissionCatalog,
  useTenantRoles,
  useUpdateTenantRole,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { PermissionCatalogItemDto, TenantStudioRoleDto } from "@/contracts";
import {
  draftFromRole,
  EMPTY_ROLE_DRAFT,
  flattenCatalogPermissions,
  groupPermissionsByCategory,
  resolveRoleColor,
  sameSet,
  slugifyRoleKey,
  triggerCatalogJsonDownload,
  type EditorTab,
  type RoleDraft,
  type RoleScope,
} from "./role-studio-utils";

function mapMutationError(error: unknown, fallback: string): {
  formError: string | null;
  fieldErrors: { name?: string; key?: string; officeId?: string };
} {
  if (!isApiError(error)) {
    return {
      formError: error instanceof Error ? error.message : fallback,
      fieldErrors: {},
    };
  }
  const fieldErrors: { name?: string; key?: string; officeId?: string } = {};
  for (const detail of error.details) {
    if (detail.field === "name" && !fieldErrors.name) fieldErrors.name = detail.message;
    else if (detail.field === "key" && !fieldErrors.key) fieldErrors.key = detail.message;
    else if (detail.field === "officeId" && !fieldErrors.officeId) {
      fieldErrors.officeId = detail.message;
    }
  }
  const hasFieldError = Boolean(fieldErrors.name || fieldErrors.key || fieldErrors.officeId);
  return {
    formError: hasFieldError ? null : error.message,
    fieldErrors,
  };
}

export function useTenantRolesStudio(tenantId: string) {
  const { confirmDialog, showToast } = useUiFeedback();
  const rolesQuery = useTenantRoles(tenantId);
  const catalogQuery = usePermissionCatalog();
  const createRole = useCreateTenantRole(tenantId);
  const updateRole = useUpdateTenantRole(tenantId);
  const deleteRole = useDeleteTenantRole(tenantId);

  const roles = useMemo(() => rolesQuery.data?.roles ?? [], [rolesQuery.data]);
  const offices = useMemo(() => rolesQuery.data?.offices ?? [], [rolesQuery.data]);
  const catalogItems = useMemo(
    () => flattenCatalogPermissions(catalogQuery.data),
    [catalogQuery.data]
  );

  const defaultRole = useMemo(
    () => roles.find((r) => !r.isSystem) ?? roles[0] ?? null,
    [roles]
  );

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
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    key?: string;
    officeId?: string;
  }>({});

  const selectedRole = useMemo(() => {
    if (isCreating) return null;
    return roles.find((r) => r.id === selectedRoleId) ?? defaultRole;
  }, [isCreating, roles, selectedRoleId, defaultRole]);

  const effectiveDraft = useMemo(() => {
    if (isCreating) return draft;
    if (!selectedRole) return EMPTY_ROLE_DRAFT;
    if (selectedRoleId === selectedRole.id) return draft;
    return draftFromRole(selectedRole);
  }, [isCreating, selectedRole, selectedRoleId, draft]);

  const isReadOnly = selectedRole?.isSystem ?? false;
  const editorScope: RoleScope = selectedRole
    ? selectedRole.scopeType
    : effectiveDraft.scopeType;

  const isDirty = useMemo(() => {
    if (isCreating) return true;
    if (!selectedRole || selectedRole.isSystem) return false;
    return (
      effectiveDraft.name.trim() !== selectedRole.name ||
      effectiveDraft.color.toLowerCase() !== resolveRoleColor(selectedRole).toLowerCase() ||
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

  const selectedSet = useMemo(
    () => new Set(effectiveDraft.permissions),
    [effectiveDraft.permissions]
  );

  const permissionGroups = useMemo(
    () =>
      groupPermissionsByCategory(
        catalogItems,
        editorScope,
        permFilter,
        showSelectedOnly,
        selectedSet
      ),
    [catalogItems, editorScope, permFilter, showSelectedOnly, selectedSet]
  );

  const isSubmitting = createRole.isPending || updateRole.isPending || deleteRole.isPending;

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

  function selectRole(role: TenantStudioRoleDto) {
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
    if (isCreating) return;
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

  function duplicateRole(role: TenantStudioRoleDto) {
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
        color: effectiveDraft.color,
        scopeType: effectiveDraft.scopeType,
        officeId: effectiveDraft.scopeType === "office" ? effectiveDraft.officeId || null : null,
        permissions: [...effectiveDraft.permissions],
      });
      setSelectedRoleId(created.id);
      setDraft(draftFromRole(created));
      setIsCreating(false);
      showToast(`Custom role "${created.name}" created.`, "success");
    } catch (error) {
      const mapped = mapMutationError(error, "Unable to create custom role.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
      setActiveTab("display");
    }
  }

  async function handleSaveEdit() {
    if (!selectedRole) return;
    clearErrors();
    try {
      const updated = await updateRole.mutateAsync({
        roleId: selectedRole.id,
        body: {
          name: effectiveDraft.name,
          color: effectiveDraft.color,
          permissions: [...effectiveDraft.permissions],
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
      const mapped = mapMutationError(error, "Unable to update role.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
      if (mapped.fieldErrors.name) setActiveTab("display");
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
      const mapped = mapMutationError(error, "Unable to delete role.");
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
    ? effectiveDraft.color
    : selectedRole
      ? effectiveDraft.color || resolveRoleColor(selectedRole)
      : EMPTY_ROLE_DRAFT.color;

  return {
    rolesQuery,
    catalogQuery,
    roles,
    offices,
    catalogItems,
    filteredRoles,
    selectedRole,
    effectiveDraft,
    isCreating,
    activeTab,
    keyTouched,
    permFilter,
    showSelectedOnly,
    collapsedGroups,
    confirmDelete,
    formError,
    fieldErrors,
    isReadOnly,
    editorScope,
    isDirty,
    selectedSet,
    permissionGroups,
    isSubmitting,
    headerName,
    headerColor,
    roleSearch,
    setRoleSearch,
    setActiveTab,
    setConfirmDelete,
    setKeyTouched,
    setPermFilter,
    setShowSelectedOnly,
    selectRole,
    startCreate,
    duplicateRole,
    cancelCreate,
    resetDraft,
    handleDraftChange,
    setRolePermissions,
    togglePermission,
    setGroup,
    toggleGroupCollapsed,
    handleCreateRole,
    handleSaveEdit,
    handleDeleteRole,
    handleExportCatalogJson,
  };
}
