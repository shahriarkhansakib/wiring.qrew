"use client";

import React from "react";
import { isApiError } from "@/api";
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
import { TenantRoleEditorPanel } from "./TenantRoleEditorPanel";
import { TenantRoleListRail } from "./TenantRoleListRail";
import styles from "./TenantRolesView.module.css";
import { useTenantRolesStudio } from "./useTenantRolesStudio";
import { useTerms } from "@/lib/terms";

export function TenantRolesView({ tenantId }: { readonly tenantId: string }) {
  const terms = useTerms();
  const studio = useTenantRolesStudio(tenantId);

  if (studio.rolesQuery.isLoading || studio.catalogQuery.isLoading) {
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

  const queryError = studio.rolesQuery.error ?? studio.catalogQuery.error;
  if (studio.rolesQuery.isError || studio.catalogQuery.isError) {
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
                  void studio.rolesQuery.refetch();
                  void studio.catalogQuery.refetch();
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

  return (
    <Stack direction="vertical" gap="6">
      <PageHeader
        title="Roles & Permissions"
        description={`Configure ${terms.tenant}-wide and ${terms.office}-scoped roles using the canonical permission catalog.`}
        actions={
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={studio.handleExportCatalogJson}
            disabled={studio.catalogItems.length === 0}
          >
            <QrewIcon name="download" size={14} />
            <span>Export JSON ({studio.catalogItems.length})</span>
          </Button>
        }
      />

      <Section
        id="roles"
        variant="surface"
        title="Roles"
        description={`Each role is a named set of permissions from the canonical permission catalog. Custom roles can be assigned to ${terms.tenant} ${terms.members}.`}
        actions={
          <Badge variant="neutral">
            {studio.roles.filter((r) => !r.isSystem).length} custom ·{" "}
            {studio.roles.filter((r) => r.isSystem).length} system
          </Badge>
        }
      >
        {studio.roles.length === 0 && !studio.isCreating ? (
          <EmptyState
            title="No roles configured"
            description={`Create your first custom role to configure ${terms.tenant} and ${terms.office} permissions.`}
            action={
              studio.canCreate ? (
                <Button type="button" variant="primary" onClick={studio.startCreate}>
                  <QrewIcon name="plus" size={14} />
                  <span>Create role</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={styles.split} data-testid="roles-panel">
            <TenantRoleListRail
              roles={studio.roles}
              filteredRoles={studio.filteredRoles}
              selectedRoleId={studio.selectedRole?.id ?? null}
              isCreating={studio.isCreating}
              canCreate={studio.canCreate}
              headerName={studio.headerName}
              headerColor={studio.headerColor}
              roleSearch={studio.roleSearch}
              onRoleSearchChange={studio.setRoleSearch}
              onStartCreate={studio.startCreate}
              onSelectRole={studio.selectRole}
            />

            <TenantRoleEditorPanel
              isCreating={studio.isCreating}
              selectedRole={studio.selectedRole}
              roles={studio.roles}
              members={studio.members}
              effectiveDraft={studio.effectiveDraft}
              editorScope={studio.editorScope}
              headerName={studio.headerName}
              headerColor={studio.headerColor}
              isReadOnly={studio.isReadOnly}
              canCreate={studio.canCreate}
              canUpdate={studio.canUpdate}
              canGrantPermissions={studio.canGrantPermissions}
              canDelete={studio.canDelete}
              canAssignRoles={studio.canAssignRoles}
              isDirty={studio.isDirty}
              isSubmitting={studio.isSubmitting}
              activeTab={studio.activeTab}
              confirmDelete={studio.confirmDelete}
              keyTouched={studio.keyTouched}
              offices={studio.offices}
              catalogItems={studio.catalogItems}
              permFilter={studio.permFilter}
              showSelectedOnly={studio.showSelectedOnly}
              selectedSet={studio.selectedSet}
              permissionGroups={studio.permissionGroups}
              collapsedGroups={studio.collapsedGroups}
              formError={studio.formError}
              fieldErrors={studio.fieldErrors}
              onActiveTabChange={studio.setActiveTab}
              onConfirmDeleteChange={studio.setConfirmDelete}
              onDeleteRole={() => void studio.handleDeleteRole()}
              onDuplicateRole={studio.duplicateRole}
              onDraftChange={studio.handleDraftChange}
              onKeyTouched={() => studio.setKeyTouched(true)}
              onPermFilterChange={studio.setPermFilter}
              onToggleSelectedOnly={() => studio.setShowSelectedOnly((prev) => !prev)}
              onClearPermissions={() => studio.setRolePermissions([])}
              onToggleGroupCollapsed={studio.toggleGroupCollapsed}
              onSetGroup={studio.setGroup}
              onTogglePermission={studio.togglePermission}
              onCancelCreate={studio.cancelCreate}
              onCreateRole={() => void studio.handleCreateRole()}
              onResetDraft={studio.resetDraft}
              onSaveEdit={() => void studio.handleSaveEdit()}
              onUpdateMemberBaseRole={(membershipId, roleId) =>
                void studio.handleUpdateMemberBaseRole(membershipId, roleId)
              }
              onAttachCustomRole={(membershipId, roleId) =>
                void studio.handleAttachCustomRole(membershipId, roleId)
              }
              onDetachCustomRole={(membershipId, roleId) =>
                void studio.handleDetachCustomRole(membershipId, roleId)
              }
            />
          </div>
        )}
      </Section>
    </Stack>
  );
}
