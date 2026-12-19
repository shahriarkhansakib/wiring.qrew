"use client";

import React from "react";
import { isApiError } from "@/api";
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
  Tabs,
} from "@/components/ui";
import { roleColorFromKey } from "./office-roles-helpers";
import { OfficeRoleListRail } from "./OfficeRoleListRail";
import { CreateOfficeRoleModalContent, EditOfficeRoleModalContent } from "./OfficeRoleModals";
import { OfficeRolePermissionsPanel } from "./OfficeRolePermissionsPanel";
import styles from "./OfficeRolesPermissionsView.module.css";
import { OfficeRoleStaffPanel } from "./OfficeRoleStaffPanel";
import { useOfficeRolesStudio, type OfficeRoleTab } from "./useOfficeRolesStudio";
import { useTerms } from "@/lib/terms";

export function OfficeRolesPermissionsView({
  officeId,
  tenantId,
}: {
  readonly officeId: string;
  readonly tenantId?: string | null;
}) {
  const t = useTerms();
  const resolvedTenantId = tenantId ?? "";
  const { openModal, closeModal } = useUiFeedback();
  const studio = useOfficeRolesStudio(resolvedTenantId, officeId);

  if (studio.rolesQuery.isLoading || studio.membersQuery.isLoading || studio.catalogQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader
          title={`${t.Office} Roles & Permissions`}
          description={`Configure role-based access control and staff role assignments for this ${t.office}.`}
        />
        <div className={styles.split}>
          <Skeleton height="320px" />
          <Skeleton height="480px" />
        </div>
      </Stack>
    );
  }

  const queryError =
    studio.rolesQuery.error ?? studio.membersQuery.error ?? studio.catalogQuery.error;
  if (studio.rolesQuery.isError || studio.membersQuery.isError || studio.catalogQuery.isError) {
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader
          title={`${t.Office} Roles & Permissions`}
          description={`Configure role-based access control and staff role assignments for this ${t.office}.`}
        />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : `Unable to load ${t.office} roles`}
          description={
            isApiError(queryError)
              ? queryError.message
              : `An unexpected error occurred while loading ${t.office} roles.`
          }
          action={
            isForbidden ? undefined : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void studio.rolesQuery.refetch();
                  void studio.membersQuery.refetch();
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

  function openCreateModal() {
    openModal({
      title: `Create ${t.Office} Role`,
      content: (
        <CreateOfficeRoleModalContent
          tenantId={resolvedTenantId}
          officeId={officeId}
          roles={studio.roles}
          onCreated={(roleId) => studio.setSelectedRoleId(roleId)}
          onCancel={closeModal}
        />
      ),
    });
  }

  function openEditModal() {
    if (!studio.activeRole || studio.activeRole.isSystem) return;
    openModal({
      title: `Edit ${studio.activeRole.name}`,
      content: (
        <EditOfficeRoleModalContent
          tenantId={resolvedTenantId}
          officeId={officeId}
          role={studio.activeRole}
          onCancel={closeModal}
        />
      ),
    });
  }

  return (
    <Stack direction="vertical" gap="6">
      <PageHeader
        title={`${t.Office} Roles & Permissions`}
        description={`Configure role-based access control and staff assignments for ${studio.officeName}.`}
      />

      <Section
        variant="surface"
        title="Roles Studio"
        description={`Built-in system roles are read-only while custom roles can be tailored and assigned to ${t.office} staff.`}
        actions={
          <Badge variant="neutral">
            {studio.roles.filter((r) => !r.isSystem).length} custom ·{" "}
            {studio.roles.filter((r) => r.isSystem).length} system
          </Badge>
        }
      >
        {studio.roles.length === 0 ? (
          <EmptyState
            title={`No ${t.office} roles found`}
            description={`Create a custom ${t.office} role to define permissions for this ${t.office}.`}
            action={
              studio.canCreate ? (
                <Button type="button" variant="primary" onClick={openCreateModal}>
                  <QrewIcon name="plus" size={14} />
                  <span>New Role</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={styles.split}>
            <OfficeRoleListRail
              roles={studio.roles}
              assignments={studio.assignments}
              selectedRoleId={studio.activeRole?.id ?? null}
              canCreate={studio.canCreate}
              onSelectRole={studio.setSelectedRoleId}
              onOpenCreateModal={openCreateModal}
            />

            {studio.activeRole ? (
              <div className={styles.editor}>
                <div className={styles.editorHeader}>
                  <div className={styles.editorTitleGroup}>
                    <div className={styles.editorTitleRow}>
                      <span
                        className={`${styles.roleDot} ${styles.roleDotLg}`}
                        style={{ "--local-role-color": roleColorFromKey(studio.activeRole.key) }}
                        aria-hidden="true"
                      />
                      <h2 className={styles.editorTitle}>{studio.activeRole.name}</h2>
                      <Badge variant={studio.activeRole.isSystem ? "neutral" : "accent"}>
                        {studio.activeRole.isSystem ? "System Role" : "Custom Role"}
                      </Badge>
                    </div>
                    <p className={styles.editorDesc}>
                      <code>{studio.activeRole.key}</code>
                    </p>
                  </div>

                  {!studio.activeRole.isSystem ? (
                    <div className={styles.editorActions}>
                      {studio.canUpdate ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={studio.isMutating}
                          onClick={openEditModal}
                        >
                          Edit Role
                        </Button>
                      ) : null}
                      {studio.canDelete ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={studio.isMutating}
                          onClick={studio.handleDeleteRole}
                        >
                          Delete Role
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {studio.activeRole.isSystem ? (
                  <Alert
                    variant="info"
                    title="Read-only system role"
                    description={`System roles are managed by Qrew and cannot be edited or deleted. Create a custom ${t.office} role to define your own permission set.`}
                  />
                ) : null}

                {studio.actionError ? (
                  <Alert variant="danger" title="Action failed" description={studio.actionError} />
                ) : null}

                <Tabs
                  activeId={studio.activeTab}
                  onChange={(id) => studio.setActiveTab(id as OfficeRoleTab)}
                  items={[
                    {
                      id: "permissions",
                      label: "Permissions",
                      badge: studio.activeRole.permissions.length,
                    },
                    {
                      id: "members",
                      label: `Manage ${t.Members}`,
                      badge: studio.roleAssignments.length,
                    },
                  ]}
                />

                {studio.activeTab === "permissions" ? (
                  <OfficeRolePermissionsPanel
                    searchQuery={studio.searchQuery}
                    filteredCategories={studio.filteredCategories}
                    allVisiblePerms={studio.allVisiblePerms}
                    allVisibleGranted={studio.allVisibleGranted}
                    grantedSet={studio.grantedSet}
                    isReadOnly={studio.isRoleReadOnly}
                    isUpdating={studio.isMutating}
                    permissionsError={studio.permissionsError}
                    onSearchQueryChange={studio.setSearchQuery}
                    onToggleAllVisible={() => void studio.toggleAllVisible()}
                    onTogglePermission={(perm) => void studio.togglePermission(perm)}
                    onToggleGroup={(perms, grantAll) => void studio.toggleGroup(perms, grantAll)}
                  />
                ) : (
                  <OfficeRoleStaffPanel
                    officeName={studio.officeName}
                    activeRole={studio.activeRole}
                    allRoles={studio.roles}
                    allAssignments={studio.assignments}
                    roleAssignments={studio.roleAssignments}
                    eligibleTenantMembers={studio.eligibleTenantMembers}
                    selectedCandidateId={studio.resolvedCandidateId}
                    canAddMember={studio.canAddMember}
                    canAssignRole={studio.canAssignRole}
                    canRemoveMember={studio.canRemoveMember}
                    isMutating={studio.isMutating}
                    onSelectedCandidateChange={studio.setSelectedCandidateId}
                    onAssignCandidate={() => void studio.handleAssignCandidate()}
                    onReassignMember={(assignmentId, roleId) =>
                      void studio.handleReassignMember(assignmentId, roleId)
                    }
                    onRevokeAssignment={(assignmentId) =>
                      void studio.handleRevokeAssignment(assignmentId)
                    }
                    onAttachCustomRole={(assignmentId, roleId) =>
                      void studio.handleAttachCustomRole(assignmentId, roleId)
                    }
                    onDetachCustomRole={(assignmentId, roleId) =>
                      void studio.handleDetachCustomRole(assignmentId, roleId)
                    }
                  />
                )}
              </div>
            ) : null}
          </div>
        )}
      </Section>
    </Stack>
  );
}
