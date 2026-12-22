"use client";

import React, { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  isApiError,
  officeKeys,
  useDeleteOfficeRole,
  useOfficeModules,
  useOfficeRoles,
  usePermissionCatalog,
  useUpdateOfficeRole,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  Switch,
} from "@/components/ui";
import type { PermissionCatalogItemDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import {
  extractAdminOfficeCatalogCategories,
  filterAdminOfficeCatalogCategories,
  getOfficeAdminRolesMode,
  isSensitivePermissionKey,
  mapOfficeAdminRoleError,
  roleColorFromKey,
  toggleAdminPermissionKeys,
} from "./office-admin-roles-helpers";
import {
  CreateAdminOfficeRoleModalContent,
  EditAdminOfficeRoleModalContent,
} from "./OfficeAdminRoleModals";
import { OfficeAdminRoleListRail } from "./OfficeAdminRoleListRail";
import styles from "./OfficeAdminRolesView.module.css";

export function OfficeAdminRolesView({
  tenantId,
  officeId,
}: {
  readonly tenantId: string;
  readonly officeId: string;
}) {
  const t = useTerms();
  const queryClient = useQueryClient();
  const { openModal, closeModal, showToast, confirmDialog } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canCreate = useCan("office.role.create", officeScope).allowed;
  const canUpdate = useCan("office.role.update", officeScope).allowed;
  const canGrantPermissions = useCan("office.role.grant_permission", officeScope).allowed;
  const canDelete = useCan("office.role.delete", officeScope).allowed;

  const rolesQuery = useOfficeRoles(tenantId, officeId);
  const catalogQuery = usePermissionCatalog();
  const modulesQuery = useOfficeModules(tenantId, officeId);

  const updateRole = useUpdateOfficeRole(tenantId, officeId);
  const deleteRole = useDeleteOfficeRole(tenantId, officeId);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const activeRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId]
  );

  const officeAdminRoleManagement = modulesQuery.data?.officeAdminRoleManagement ?? false;
  const mode = getOfficeAdminRolesMode({
    officeAdminRoleManagement,
    canCreate,
    canUpdate,
    canGrantPermissions,
    canDelete,
  });
  const isRoleReadOnly = Boolean(activeRole?.isSystem) || mode.isReadOnly;

  const categories = useMemo(
    () => extractAdminOfficeCatalogCategories(catalogQuery.data),
    [catalogQuery.data]
  );
  const filteredCategories = useMemo(
    () => filterAdminOfficeCatalogCategories(categories, searchQuery),
    [categories, searchQuery]
  );
  const grantedSet = useMemo(() => new Set(activeRole?.permissions ?? []), [activeRole]);

  if (rolesQuery.isLoading || catalogQuery.isLoading) {
    return (
      <Stack gap="6">
        <PageHeader
          title={`${t.Office} Roles`}
          description={`View and manage custom roles for this ${t.office}.`}
        />
        <div className={styles.split}>
          <Skeleton height="300px" />
          <Skeleton height="420px" />
        </div>
      </Stack>
    );
  }

  const queryError = rolesQuery.error ?? catalogQuery.error;
  if (rolesQuery.isError || catalogQuery.isError) {
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack gap="6">
        <PageHeader
          title={`${t.Office} Roles`}
          description={`View and manage custom roles for this ${t.office}.`}
        />
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : `Unable to load ${t.office} roles`}
          description={isApiError(queryError) ? queryError.message : `Could not load ${t.office} roles.`}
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

  function handleRoleWriteError(error: unknown, fallback: string) {
    const mapped = mapOfficeAdminRoleError(error, fallback);
    const msg = mapped.formError ?? mapped.fieldErrors.permissions ?? mapped.fieldErrors.name ?? fallback;
    setActionError(msg);
    showToast(msg, "danger");
    if (mapped.isDisabledError) {
      void queryClient.invalidateQueries({ queryKey: officeKeys.modules.all(tenantId, officeId) });
    }
  }

  async function togglePermission(perm: PermissionCatalogItemDto) {
    if (!activeRole || isRoleReadOnly) return;
    setActionError(null);
    const next = toggleAdminPermissionKeys(
      activeRole.permissions,
      [perm],
      !grantedSet.has(perm.key)
    );
    try {
      await updateRole.mutateAsync({ roleId: activeRole.id, body: { permissions: next } });
    } catch (error) {
      handleRoleWriteError(error, "Unable to update permissions.");
    }
  }

  function openCreateModal() {
    openModal({
      title: `Create ${t.Office} Role`,
      content: (
        <CreateAdminOfficeRoleModalContent
          tenantId={tenantId}
          officeId={officeId}
          roles={roles}
          onCreated={(id) => setSelectedRoleId(id)}
          onCancel={closeModal}
        />
      ),
    });
  }

  function openEditModal() {
    if (!activeRole || activeRole.isSystem) return;
    openModal({
      title: `Edit ${activeRole.name}`,
      content: (
        <EditAdminOfficeRoleModalContent
          tenantId={tenantId}
          officeId={officeId}
          role={activeRole}
          onCancel={closeModal}
        />
      ),
    });
  }

  function handleDeleteRole() {
    if (!activeRole || activeRole.isSystem || !mode.canDelete) return;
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
          handleRoleWriteError(error, "Unable to delete role.");
        }
      },
    });
  }

  const systemRoles = roles.filter((r) => r.isSystem);
  const customRoles = roles.filter((r) => !r.isSystem);

  return (
    <Stack gap="6">
      <PageHeader
        title={`${t.Office} Roles`}
        description={`View and manage roles for this ${t.office}. Assign roles to staff in Staffs Management.`}
      />

      {!mode.isDelegated ? (
        <Alert
          variant="info"
          title="Read-only role directory"
          description={`${t.Office} Configuration has disabled creating and editing roles from ${t.Office} Admin. You can still assign existing roles in Staffs Management.`}
        />
      ) : null}

      <Section
        variant="surface"
        title="Roles"
        actions={
          <Badge variant="neutral">
            {customRoles.length} custom · {systemRoles.length} system
          </Badge>
        }
      >
        {roles.length === 0 ? (
          <EmptyState
            title={`No ${t.office} roles found`}
            description={`No roles are defined for this ${t.office}.`}
            action={
              mode.canCreate ? (
                <Button type="button" variant="primary" onClick={openCreateModal}>
                  <QrewIcon name="plus" size={14} />
                  <span>New Role</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={styles.split}>
            <OfficeAdminRoleListRail
              roles={roles}
              selectedRoleId={activeRole?.id ?? null}
              canCreate={mode.canCreate}
              onSelectRole={(roleId) => {
                setActionError(null);
                setSelectedRoleId(roleId);
              }}
              onOpenCreateModal={openCreateModal}
            />

            {activeRole ? (
              <div className={styles.editor}>
                <div className={styles.editorHeader}>
                  <div className={styles.editorTitleGroup}>
                    <div className={styles.editorTitleRow}>
                      <span
                        className={`${styles.roleDot} ${styles.roleDotLg}`}
                        style={{ "--local-role-color": roleColorFromKey(activeRole.key) }}
                        aria-hidden="true"
                      />
                      <h2 className={styles.editorTitle}>{activeRole.name}</h2>
                      <Badge variant={activeRole.isSystem ? "neutral" : "accent"}>
                        {activeRole.isSystem ? "System Role" : "Custom Role"}
                      </Badge>
                    </div>
                    <p className={styles.editorDesc}>
                      <code>{activeRole.key}</code>
                    </p>
                  </div>

                  {!activeRole.isSystem && mode.isDelegated ? (
                    <div className={styles.editorActions}>
                      {mode.canUpdate ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={updateRole.isPending || deleteRole.isPending}
                          onClick={openEditModal}
                        >
                          Edit Role
                        </Button>
                      ) : null}
                      {mode.canDelete ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={updateRole.isPending || deleteRole.isPending}
                          onClick={handleDeleteRole}
                        >
                          Delete Role
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {activeRole.isSystem ? (
                  <Alert
                    variant="info"
                    title="Owner role: read-only"
                    description={`The ${t.office} owner role holds every ${t.office} permission, including the actions only an owner may take, so it cannot be edited or deleted.`}
                  />
                ) : null}

                {actionError ? (
                  <Alert variant="danger" title="Action failed" description={actionError} />
                ) : null}

                <div className={styles.toolbar}>
                  <div className={styles.searchWrap}>
                    <Input
                      type="search"
                      aria-label="Filter permissions"
                      placeholder="Filter permissions by key or description..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                </div>

                {filteredCategories.length === 0 ? (
                  <EmptyState
                    size="sm"
                    title="No matching permissions"
                    description="Adjust your search filter to see permissions."
                  />
                ) : (
                  <Stack gap="3">
                    {filteredCategories.map((cat) => (
                      <div key={cat.catName} className={styles.categoryCard}>
                        <div className={styles.categoryHeader}>
                          <h3 className={styles.categoryTitle}>{cat.catName}</h3>
                          <Badge variant="neutral">
                            {cat.visible.filter((p) => grantedSet.has(p.key)).length} / {cat.visible.length}
                          </Badge>
                        </div>
                        <div className={styles.permGrid}>
                          {cat.visible.map((perm) => {
                            const checked = grantedSet.has(perm.key);
                            return (
                              <div key={perm.key} className={styles.permCard}>
                                <div className={styles.permCardText}>
                                  <span className={styles.permTitle}>{perm.description}</span>
                                  <span className={styles.permKey}>{perm.key}</span>
                                  {isSensitivePermissionKey(perm.key) ? (
                                    <Badge variant="warning">Sensitive</Badge>
                                  ) : null}
                                </div>
                                <Switch
                                  ariaLabel={perm.key}
                                  checked={checked}
                                  disabled={isRoleReadOnly || updateRole.isPending}
                                  onCheckedChange={() => void togglePermission(perm)}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </Stack>
                )}
              </div>
            ) : null}
          </div>
        )}
      </Section>
    </Stack>
  );
}
