"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCreateTenantRole,
  useDeleteTenantRole,
  usePermissionCatalog,
  useTenantRoles,
  useUpdateTenantRole,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  PageHeader,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { PermissionCatalogItemDto, TenantStudioRoleDto } from "@/contracts";
import {
  canonicalizeRolePermissions,
  draftFromRole,
  EMPTY_ROLE_DRAFT,
  flattenCatalogPermissions,
  groupPermissionsByCategory,
  resolveRoleColor,
  sameSet,
  slugifyRoleKey,
  type EditorTab,
  type RoleDraft,
  type RoleScope,
} from "./role-studio-utils";
import { TenantRoleEditorPanel } from "./TenantRoleEditorPanel";
import { TenantRoleListRail } from "./TenantRoleListRail";
import styles from "./TenantRolesView.module.css";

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

export function TenantRolesView({ tenantId }: { readonly tenantId: string }) {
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
    return draftFromRole(selectedRole, catalogItems);
  }, [isCreating, selectedRole, selectedRoleId, draft, catalogItems]);

  const isReadOnly = selectedRole?.isSystem ?? false;
  const editorScope: RoleScope = selectedRole
    ? selectedRole.scopeType
    : effectiveDraft.scopeType;

  const isDirty = useMemo(() => {
    if (isCreating) return true;
    if (!selectedRole || selectedRole.isSystem) return false;
    const canonicalRolePerms = canonicalizeRolePermissions(selectedRole.permissions, catalogItems);
    return (
      effectiveDraft.name.trim() !== selectedRole.name ||
      effectiveDraft.color.toLowerCase() !== resolveRoleColor(selectedRole).toLowerCase() ||
      !sameSet(effectiveDraft.permissions, canonicalRolePerms)
    );
  }, [isCreating, selectedRole, effectiveDraft, catalogItems]);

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
      setDraft(draftFromRole(role, catalogItems));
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

  function handleDuplicateRole(role: TenantStudioRoleDto) {
    runWithUnsavedGuard(() => {
      clearErrors();
      const baseDraft = draftFromRole(role, catalogItems);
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
    setDraft(defaultRole ? draftFromRole(defaultRole, catalogItems) : EMPTY_ROLE_DRAFT);
  }

  function resetDraft() {
    clearErrors();
    if (selectedRole) setDraft(draftFromRole(selectedRole, catalogItems));
  }

  function handleDraftChange(updater: (prev: RoleDraft) => RoleDraft) {
    setDraft((prev) =>
      updater(
        isCreating || !selectedRole || selectedRoleId === selectedRole.id
          ? prev
          : draftFromRole(selectedRole, catalogItems)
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
      setDraft(draftFromRole(created, catalogItems));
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
      setDraft(draftFromRole(updated, catalogItems));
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
    const blob = new Blob([JSON.stringify(catalogItems, null, 2) + "\n"], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "permission-catalog.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${catalogItems.length} catalog permissions.`, "success");
  }

  if (rolesQuery.isLoading || catalogQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader title="Roles & Permissions" />
        <div className={styles.split}>
          <div className={styles.loadingRail}>
            <Skeleton height="36px" />
            <Skeleton height="32px" />
            <Skeleton height="240px" />
          </div>
          <Skeleton height="420px" />
        </div>
      </Stack>
    );
  }

  const queryError = rolesQuery.error ?? catalogQuery.error;
  if (rolesQuery.isError || catalogQuery.isError) {
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader title="Roles & Permissions" />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : "Unable to load roles and permissions"}
          description={
            isApiError(queryError)
              ? queryError.message
              : "An unexpected error occurred while loading roles."
          }
          action={
            isForbidden ? undefined : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void rolesQuery.refetch();
                  void catalogQuery.refetch();
                }}
              >
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  const headerName = isCreating
    ? effectiveDraft.name.trim() || "New role"
    : selectedRole?.name ?? "Select a role";
  const headerColor = isCreating
    ? effectiveDraft.color
    : selectedRole
      ? effectiveDraft.color || resolveRoleColor(selectedRole)
      : EMPTY_ROLE_DRAFT.color;

  return (
    <Stack direction="vertical" gap="6">
      <PageHeader
        title="Roles & Permissions"
        description="Configure tenant-wide and office-scoped roles using the canonical permission catalog."
        actions={
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleExportCatalogJson}
            disabled={catalogItems.length === 0}
          >
            <QrewIcon name="download" size={14} />
            <span>Export JSON ({catalogItems.length})</span>
          </Button>
        }
      />

      <Section
        id="roles"
        variant="surface"
        title="Roles"
        description="Each role is a named set of permissions from the canonical permission catalog. Custom roles can be assigned to tenant members."
        actions={
          <Badge variant="neutral">
            {roles.filter((r) => !r.isSystem).length} custom ·{" "}
            {roles.filter((r) => r.isSystem).length} system
          </Badge>
        }
      >
        {roles.length === 0 && !isCreating ? (
          <EmptyState
            title="No roles configured"
            description="Create your first custom role to configure tenant and office permissions."
            action={
              <Button type="button" variant="primary" onClick={startCreate}>
                <QrewIcon name="plus" size={14} />
                <span>Create role</span>
              </Button>
            }
          />
        ) : (
          <div className={styles.split} data-testid="roles-panel">
            <TenantRoleListRail
              roles={roles}
              filteredRoles={filteredRoles}
              selectedRoleId={selectedRole?.id ?? null}
              isCreating={isCreating}
              headerName={headerName}
              headerColor={headerColor}
              roleSearch={roleSearch}
              onRoleSearchChange={setRoleSearch}
              onStartCreate={startCreate}
              onSelectRole={selectRole}
            />

            <TenantRoleEditorPanel
              isCreating={isCreating}
              selectedRole={selectedRole}
              effectiveDraft={effectiveDraft}
              editorScope={editorScope}
              headerName={headerName}
              headerColor={headerColor}
              isReadOnly={isReadOnly}
              isDirty={isDirty}
              isSubmitting={isSubmitting}
              activeTab={activeTab}
              confirmDelete={confirmDelete}
              keyTouched={keyTouched}
              offices={offices}
              catalogItems={catalogItems}
              permFilter={permFilter}
              showSelectedOnly={showSelectedOnly}
              selectedSet={selectedSet}
              permissionGroups={permissionGroups}
              collapsedGroups={collapsedGroups}
              formError={formError}
              fieldErrors={fieldErrors}
              onActiveTabChange={setActiveTab}
              onConfirmDeleteChange={setConfirmDelete}
              onDeleteRole={() => void handleDeleteRole()}
              onDuplicateRole={handleDuplicateRole}
              onDraftChange={handleDraftChange}
              onKeyTouched={() => setKeyTouched(true)}
              onPermFilterChange={setPermFilter}
              onToggleSelectedOnly={() => setShowSelectedOnly((prev) => !prev)}
              onClearPermissions={() => setRolePermissions([])}
              onToggleGroupCollapsed={toggleGroupCollapsed}
              onSetGroup={setGroup}
              onTogglePermission={togglePermission}
              onCancelCreate={cancelCreate}
              onCreateRole={() => void handleCreateRole()}
              onResetDraft={resetDraft}
              onSaveEdit={() => void handleSaveEdit()}
            />
          </div>
        )}
      </Section>
    </Stack>
  );
}
