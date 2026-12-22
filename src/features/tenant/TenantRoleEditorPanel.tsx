"use client";

import React from "react";
import { Alert, Badge, Button, EmptyState, QrewIcon, Tabs } from "@/components/ui";
import type {
  OfficeDto,
  PermissionCatalogItemDto,
  RoleDto,
  TenantMemberDto,
} from "@/contracts";
import type {
  EditorTab,
  PermissionCategoryGroup,
  RoleDraft,
  RoleScope,
} from "./role-studio-utils";
import { TenantRoleDisplayTab } from "./TenantRoleDisplayTab";
import { TenantRoleMembersTab } from "./TenantRoleMembersTab";
import { TenantRolePermissionsTab } from "./TenantRolePermissionsTab";
import styles from "./TenantRolesView.module.css";
import { useTerms } from "@/lib/terms";

interface TenantRoleEditorPanelProps {
  readonly isCreating: boolean;
  readonly selectedRole: RoleDto | null;
  readonly roles: readonly RoleDto[];
  readonly members: readonly TenantMemberDto[];
  readonly effectiveDraft: RoleDraft;
  readonly editorScope: RoleScope;
  readonly headerName: string;
  readonly headerColor: string;
  readonly isReadOnly: boolean;
  readonly canCreate: boolean;
  readonly canUpdate: boolean;
  readonly canGrantPermissions: boolean;
  readonly canDelete: boolean;
  readonly canAssignRoles: boolean;
  readonly isDirty: boolean;
  readonly isSubmitting: boolean;
  readonly activeTab: EditorTab;
  readonly confirmDelete: boolean;
  readonly keyTouched: boolean;
  readonly offices: readonly OfficeDto[];
  readonly catalogItems: readonly PermissionCatalogItemDto[];
  readonly permFilter: string;
  readonly showSelectedOnly: boolean;
  readonly selectedSet: ReadonlySet<string>;
  readonly permissionGroups: readonly PermissionCategoryGroup[];
  readonly collapsedGroups: ReadonlySet<string>;
  readonly formError: string | null;
  readonly fieldErrors: {
    readonly name?: string;
    readonly key?: string;
    readonly officeId?: string;
    readonly permissions?: string;
  };
  readonly onActiveTabChange: (tab: EditorTab) => void;
  readonly onConfirmDeleteChange: (open: boolean) => void;
  readonly onDeleteRole: () => void;
  readonly onDuplicateRole: (role: RoleDto) => void;
  readonly onDraftChange: (updater: (prev: RoleDraft) => RoleDraft) => void;
  readonly onKeyTouched: () => void;
  readonly onPermFilterChange: (value: string) => void;
  readonly onToggleSelectedOnly: () => void;
  readonly onClearPermissions: () => void;
  readonly onToggleGroupCollapsed: (category: string) => void;
  readonly onSetGroup: (items: readonly PermissionCatalogItemDto[], enabled: boolean) => void;
  readonly onTogglePermission: (key: string) => void;
  readonly onCancelCreate: () => void;
  readonly onCreateRole: () => void;
  readonly onResetDraft: () => void;
  readonly onSaveEdit: () => void;
  readonly onUpdateMemberBaseRole: (membershipId: string, roleId: string) => void;
  readonly onAttachCustomRole: (membershipId: string, roleId: string) => void;
  readonly onDetachCustomRole: (membershipId: string, roleId: string) => void;
}

export function TenantRoleEditorPanel({
  isCreating,
  selectedRole,
  roles,
  members,
  effectiveDraft,
  editorScope,
  headerName,
  headerColor,
  isReadOnly,
  canCreate,
  canUpdate,
  canGrantPermissions,
  canDelete,
  canAssignRoles,
  isDirty,
  isSubmitting,
  activeTab,
  confirmDelete,
  keyTouched,
  offices,
  catalogItems,
  permFilter,
  showSelectedOnly,
  selectedSet,
  permissionGroups,
  collapsedGroups,
  formError,
  fieldErrors,
  onActiveTabChange,
  onConfirmDeleteChange,
  onDeleteRole,
  onDuplicateRole,
  onDraftChange,
  onKeyTouched,
  onPermFilterChange,
  onToggleSelectedOnly,
  onClearPermissions,
  onToggleGroupCollapsed,
  onSetGroup,
  onTogglePermission,
  onCancelCreate,
  onCreateRole,
  onResetDraft,
  onSaveEdit,
  onUpdateMemberBaseRole,
  onAttachCustomRole,
  onDetachCustomRole,
}: TenantRoleEditorPanelProps) {
  const terms = useTerms();
  const hasEditor = isCreating || Boolean(selectedRole);

  if (!hasEditor) {
    return (
      <div className={styles.editor}>
        <EmptyState
          title="No role selected"
          description="Select a role from the list to inspect its permissions, or create a new custom role."
        />
      </div>
    );
  }

  const displayReadOnly = isReadOnly || (!isCreating && !canUpdate);
  const permissionsReadOnly = isReadOnly || (!isCreating && !canGrantPermissions);
  const tabItems = [
    { id: "display", label: "Display" },
    { id: "permissions", label: `Permissions (${effectiveDraft.permissions.length})` },
    ...(isCreating || !selectedRole ? [] : [{ id: "members", label: terms.Members }]),
  ];

  return (
    <div className={styles.editor}>
      <div className={styles.editorTop}>
        <div className={styles.editorTitleWrap}>
          <span
            className={`${styles.roleDot} ${styles.roleDotLg}`}
            style={{ "--local-role-color": headerColor }}
            aria-hidden="true"
          />
          <h3 className={styles.editorTitle}>
            {isCreating ? "Create role" : "Edit role"} — {headerName}
          </h3>
          <Badge variant={editorScope === "office" ? "info" : "accent"}>{editorScope}</Badge>
        </div>

        <div className={styles.editorActions}>
          {!isCreating && selectedRole && canCreate ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => onDuplicateRole(selectedRole)}
              data-testid={`duplicate-role-${selectedRole.key}`}
            >
              Duplicate
            </Button>
          ) : null}

          {selectedRole && !selectedRole.isSystem && canDelete ? (
            confirmDelete ? (
              <div className={styles.confirmDelete}>
                <span className={styles.confirmText}>Delete this role?</span>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  loading={isSubmitting}
                  data-testid={`confirm-delete-role-${selectedRole.key}`}
                  onClick={onDeleteRole}
                >
                  Delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={isSubmitting}
                  onClick={() => onConfirmDeleteChange(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="danger"
                disabled={isSubmitting}
                data-testid={`delete-role-${selectedRole.key}`}
                onClick={() => onConfirmDeleteChange(true)}
              >
                <QrewIcon name="trash" size={13} />
                <span>Delete role</span>
              </Button>
            )
          ) : null}
        </div>
      </div>

      {formError ? (
        <Alert variant="danger" title="Action failed" description={formError} />
      ) : null}

      <Tabs
        activeId={activeTab}
        onChange={(value) => onActiveTabChange(value as EditorTab)}
        items={tabItems}
      />

      {isReadOnly ? (
        <Alert
          variant="info"
          title="Owner role: read-only"
          description="The owner role holds every permission of its side, including the actions only an owner may take, so it cannot be edited or deleted. Create a custom role to choose permissions."
        />
      ) : null}

      {activeTab === "display" ? (
        <TenantRoleDisplayTab
          isCreating={isCreating}
          isReadOnly={displayReadOnly}
          keyTouched={keyTouched}
          effectiveDraft={effectiveDraft}
          offices={offices}
          catalogItems={catalogItems}
          fieldErrors={fieldErrors}
          onDraftChange={onDraftChange}
          onKeyTouched={onKeyTouched}
          onActiveTabChange={onActiveTabChange}
        />
      ) : activeTab === "permissions" ? (
        <TenantRolePermissionsTab
          permFilter={permFilter}
          showSelectedOnly={showSelectedOnly}
          selectedCount={effectiveDraft.permissions.length}
          selectedSet={selectedSet}
          isReadOnly={permissionsReadOnly}
          permissionsError={fieldErrors.permissions}
          permissionGroups={permissionGroups}
          collapsedGroups={collapsedGroups}
          onPermFilterChange={onPermFilterChange}
          onToggleSelectedOnly={onToggleSelectedOnly}
          onClearPermissions={onClearPermissions}
          onToggleGroupCollapsed={onToggleGroupCollapsed}
          onSetGroup={onSetGroup}
          onTogglePermission={onTogglePermission}
        />
      ) : selectedRole ? (
        <TenantRoleMembersTab
          selectedRole={selectedRole}
          tenantRoles={roles}
          members={members}
          canAssignRoles={canAssignRoles}
          isSubmitting={isSubmitting}
          onUpdateMemberBaseRole={onUpdateMemberBaseRole}
          onAttachCustomRole={onAttachCustomRole}
          onDetachCustomRole={onDetachCustomRole}
        />
      ) : null}

      {isCreating ? (
        <div className={styles.stickyBar}>
          <span className={styles.stickySummary}>
            {effectiveDraft.permissions.length} permission
            {effectiveDraft.permissions.length === 1 ? "" : "s"} selected
          </span>
          <div className={styles.stickyActions}>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={onCancelCreate}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={isSubmitting}
              data-testid="create-custom-role-btn"
              onClick={onCreateRole}
            >
              <QrewIcon name="plus" size={14} />
              <span>Create role</span>
            </Button>
          </div>
        </div>
      ) : isDirty && (canUpdate || canGrantPermissions) ? (
        <div className={styles.stickyBar} data-testid="role-unsaved-bar">
          <span className={styles.stickySummary}>Careful — you have unsaved changes!</span>
          <div className={styles.stickyActions}>
            <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onResetDraft}>
              Reset
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={isSubmitting}
              data-testid="save-role-btn"
              onClick={onSaveEdit}
            >
              Save changes
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
