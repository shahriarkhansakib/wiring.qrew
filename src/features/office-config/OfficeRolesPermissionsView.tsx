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
import { OfficeRoleListRail } from "./OfficeRoleListRail";
import { CreateOfficeRoleModalContent, EditOfficeRoleModalContent } from "./OfficeRoleModals";
import { OfficeRolePermissionsPanel } from "./OfficeRolePermissionsPanel";
import styles from "./OfficeRolesPermissionsView.module.css";
import { OfficeRoleStaffPanel } from "./OfficeRoleStaffPanel";
import { useOfficeRolesStudio, type OfficeRoleTab } from "./useOfficeRolesStudio";

export function OfficeRolesPermissionsView({
  officeId,
}: {
  readonly officeId: string;
  readonly tenantId?: string | null;
}) {
  const { openModal, closeModal } = useUiFeedback();
  const studio = useOfficeRolesStudio(officeId);

  if (studio.rolesQuery.isLoading || studio.catalogQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader
          title="Office Roles & Permissions"
          description="Configure role-based access control and staff role assignments for this office."
        />
        <div className={styles.split}>
          <Skeleton height="320px" />
          <Skeleton height="480px" />
        </div>
      </Stack>
    );
  }

  const queryError = studio.rolesQuery.error ?? studio.catalogQuery.error;
  if (studio.rolesQuery.isError || studio.catalogQuery.isError) {
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack direction="vertical" gap="6">
        <PageHeader
          title="Office Roles & Permissions"
          description="Configure role-based access control and staff role assignments for this office."
        />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : "Unable to load office roles"}
          description={
            isApiError(queryError)
              ? queryError.message
              : "An unexpected error occurred while loading office roles."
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

  function openCreateModal() {
    openModal({
      title: "Create Office Role",
      content: (
        <CreateOfficeRoleModalContent
          officeId={officeId}
          roles={studio.roles}
          onCreated={(roleId) => studio.setSelectedRoleId(roleId)}
          onCancel={closeModal}
        />
      ),
    });
  }

  function openEditModal() {
    if (!studio.activeRole) return;
    openModal({
      title: `Edit ${studio.activeRole.name}`,
      content: (
        <EditOfficeRoleModalContent
          officeId={officeId}
          role={studio.activeRole}
          onCancel={closeModal}
        />
      ),
    });
  }

  const officeName = studio.office?.name ?? officeId;

  return (
    <Stack direction="vertical" gap="6">
      <PageHeader
        title="Office Roles & Permissions"
        description={`Configure role-based access control and staff assignments for ${officeName}.`}
      />

      <Section
        variant="surface"
        title="Roles Studio"
        description="Built-in system roles protect core defaults while custom roles can be tailored and assigned to office staff."
        actions={
          <Badge variant="neutral">
            {studio.roles.filter((r) => !r.isSystem).length} custom ·{" "}
            {studio.roles.filter((r) => r.isSystem).length} system
          </Badge>
        }
      >
        {studio.roles.length === 0 ? (
          <EmptyState
            title="No office roles found"
            description="Create a custom office role to define permissions for this branch."
            action={
              <Button type="button" variant="primary" onClick={openCreateModal}>
                <QrewIcon name="plus" size={14} />
                <span>New Role</span>
              </Button>
            }
          />
        ) : (
          <div className={styles.split}>
            <OfficeRoleListRail
              roles={studio.roles}
              staff={studio.staff}
              selectedRoleId={studio.activeRole?.id ?? null}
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
                        style={{ "--local-role-color": studio.activeRole.color }}
                        aria-hidden="true"
                      />
                      <h2 className={styles.editorTitle}>{studio.activeRole.name}</h2>
                      <Badge variant={studio.activeRole.isSystem ? "neutral" : "accent"}>
                        {studio.activeRole.isSystem ? "System Role" : "Custom Role"}
                      </Badge>
                    </div>
                    <p className={styles.editorDesc}>{studio.activeRole.description}</p>
                  </div>

                  <div className={styles.editorActions}>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={studio.isMutating}
                      onClick={openEditModal}
                    >
                      Edit Role
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={studio.isMutating}
                      onClick={() => void studio.handleDuplicateRole()}
                    >
                      Duplicate
                    </Button>
                    {studio.activeRole.isSystem ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={studio.isMutating}
                        onClick={studio.handleResetRole}
                      >
                        Reset Default
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={studio.isMutating}
                        onClick={studio.handleDeleteRole}
                      >
                        Delete Role
                      </Button>
                    )}
                  </div>
                </div>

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
                      label: "Manage Members",
                      badge: studio.roleStaffMembers.length,
                    },
                  ]}
                />

                {studio.activeTab === "permissions" ? (
                  <OfficeRolePermissionsPanel
                    searchQuery={studio.searchQuery}
                    activeTypes={studio.activeTypes}
                    filteredCategories={studio.filteredCategories}
                    allVisiblePerms={studio.allVisiblePerms}
                    allVisibleGranted={studio.allVisibleGranted}
                    grantedSet={studio.grantedSet}
                    isUpdating={studio.isMutating}
                    onSearchQueryChange={studio.setSearchQuery}
                    onToggleAccessType={studio.toggleAccessType}
                    onToggleAllVisible={() => void studio.toggleAllVisible()}
                    onTogglePermission={(perm) => void studio.togglePermission(perm)}
                    onToggleGroup={(perms, grantAll) => void studio.toggleGroup(perms, grantAll)}
                  />
                ) : (
                  <OfficeRoleStaffPanel
                    officeName={officeName}
                    activeRole={studio.activeRole}
                    allRoles={studio.roles}
                    roleStaffMembers={studio.roleStaffMembers}
                    eligibleTenantMembers={studio.eligibleTenantMembers}
                    selectedCandidateId={studio.resolvedCandidateId}
                    isMutating={studio.isMutating}
                    onSelectedCandidateChange={studio.setSelectedCandidateId}
                    onAssignCandidate={() => void studio.handleAssignCandidate()}
                    onReassignMember={(userId, roleId) =>
                      void studio.handleReassignMember(userId, roleId)
                    }
                    onRemoveMember={(userId) => void studio.handleRemoveMember(userId)}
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
