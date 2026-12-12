"use client";

import React, { useMemo } from "react";
import {
  isApiError,
  useRemoveTenantMember,
  useTenantMembers,
  useTenantOverview,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  EmptyState,
  PageHeader,
  QrewIcon,
  RoleBadge,
  Section,
  Skeleton,
  Stack,
  StatusBadge,
} from "@/components/ui";
import { TENANT_WORKSPACE_ERROR_CODES, type TenantMemberDto } from "@/contracts";
import {
  AddTenantMemberModalContent,
  ChangeTenantRoleModalContent,
} from "./TenantMemberOfficeModals";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import { formatIsoDate, formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantMembersView.module.css";

export function TenantMembersView({ tenantId }: { tenantId: string }) {
  const membersQuery = useTenantMembers(tenantId);
  const overviewQuery = useTenantOverview(tenantId);
  const removeMember = useRemoveTenantMember(tenantId);
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const members = membersQuery.data?.members ?? [];
  const roleColorByName = useMemo(() => {
    const roles = membersQuery.data?.assignableRoles ?? [];
    return new Map(roles.map((r) => [r.name.toLowerCase(), r.color] as const));
  }, [membersQuery.data?.assignableRoles]);

  if (membersQuery.isLoading || overviewQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title="Tenant Members" />
        <Skeleton height="280px" />
      </Stack>
    );
  }

  const queryError = membersQuery.error ?? overviewQuery.error;
  if (membersQuery.isError || overviewQuery.isError) {
    if (
      isApiError(queryError) &&
      queryError.code === TENANT_WORKSPACE_ERROR_CODES.tenantNotFound
    ) {
      return <TenantNotFoundCard tenantId={tenantId} />;
    }
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title="Tenant Members" />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : "Unable to load tenant members"}
          description={
            isApiError(queryError)
              ? queryError.message
              : "An unexpected error occurred while loading tenant members."
          }
          action={
            isForbidden ? undefined : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void membersQuery.refetch();
                  void overviewQuery.refetch();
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

  const tenant = overviewQuery.data;
  if (!tenant) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }

  const handleOpenAddMember = () => {
    openModal({
      title: `Add Member to ${tenant.name}`,
      content: (
        <AddTenantMemberModalContent
          tenantId={tenant.id}
          tenantName={tenant.name}
          onCancel={closeModal}
        />
      ),
    });
  };

  const handleOpenChangeRole = (member: TenantMemberDto) => {
    openModal({
      title: `Change Tenant Role: ${member.user.name}`,
      content: (
        <ChangeTenantRoleModalContent
          tenantId={tenant.id}
          userId={member.userId}
          userName={member.user.name}
          platformRole={member.user.platformRole}
          currentRole={member.tenantRole}
          onCancel={closeModal}
        />
      ),
    });
  };

  const handleRemoveMember = (userId: string, name: string) => {
    confirmDialog({
      title: "Remove Tenant Member",
      message: `Are you sure you want to remove "${name}" from this tenant? Business rule cascade: They will also be removed from any offices in this tenant!`,
      confirmText: "Remove Member",
      confirmClass: "btn-danger",
      onConfirm: async () => {
        try {
          await removeMember.mutateAsync(userId);
          showToast(`Removed "${name}" from tenant and child offices.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : "Failed to remove member.", "danger");
        }
      },
    });
  };

  return (
    <Stack direction="vertical" gap="5">
      <PageHeader
        title="Tenant Members"
        actions={
          <Button
            id="btn-add-tenant-member"
            variant="primary"
            leftIcon={<QrewIcon name="plus" />}
            onClick={handleOpenAddMember}
          >
            Add Member
          </Button>
        }
      />

      <Section variant="surface">
        {members.length === 0 ? (
          <EmptyState
            title="No members in this tenant"
            description="Add members to this organization to allow office assignments and access."
            action={
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<QrewIcon name="plus" />}
                onClick={handleOpenAddMember}
              >
                Add Member
              </Button>
            }
          />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Member Name</th>
                  <th scope="col">Email</th>
                  <th scope="col">Tenant Role</th>
                  <th scope="col">Status</th>
                  <th scope="col">Joined Date</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.user.name}</strong>
                    </td>
                    <td>{m.user.email}</td>
                    <td>
                      <RoleBadge
                        roleName={m.tenantRole}
                        level="tenant"
                        color={roleColorByName.get(m.tenantRole.toLowerCase()) ?? null}
                      />
                    </td>
                    <td>
                      <StatusBadge status={formatLifecycleLabel(m.status)} />
                    </td>
                    <td>{formatIsoDate(m.joinedAt)}</td>
                    <td>
                      <div className={styles.actionsCell}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleOpenChangeRole(m)}
                        >
                          Change Role
                        </Button>
                        <Button
                          variant="danger-soft"
                          size="sm"
                          iconOnly
                          title="Remove Member"
                          aria-label={`Remove ${m.user.name}`}
                          onClick={() => handleRemoveMember(m.userId, m.user.name)}
                        >
                          <QrewIcon name="trash" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </Stack>
  );
}
