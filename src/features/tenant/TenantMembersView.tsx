"use client";

import React, { useMemo } from "react";
import {
  isApiError,
  useRemoveTenantMember,
  useRevokeTenantInvitation,
  useTenantInvitations,
  useTenantMembers,
  useTenantPortalSummary,
  useUpdateTenantMemberStatus,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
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
import type { TenantInvitationDto, TenantMemberDto } from "@/contracts";
import {
  ChangeTenantRoleModalContent,
  InviteTenantMemberModalContent,
} from "./TenantMemberOfficeModals";
import { ManageOfficeAssignmentsModalContent } from "./TenantOfficeAssignmentsModal";
import { TenantInvitationsSection } from "./TenantInvitationsSection";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import { formatIsoDate, formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantMembersView.module.css";

export function TenantMembersView({
  tenantId,
  tenantSlug,
}: {
  tenantId: string;
  tenantSlug: string;
}) {
  const tenantScope = useMemo(() => ({ type: "tenant" as const, tenantId }), [tenantId]);
  const canInvite = useCan("tenant.member.invite", tenantScope).allowed;
  const canRevokeInvite = useCan("tenant.member.revoke_invite", tenantScope).allowed;
  const canAssignRole = useCan("tenant.member.assign_role", tenantScope).allowed;
  const canRemove = useCan("tenant.member.remove", tenantScope).allowed;

  const membersQuery = useTenantMembers(tenantId);
  const invitationsQuery = useTenantInvitations(tenantId);
  const portalQuery = useTenantPortalSummary(tenantSlug);
  const updateStatus = useUpdateTenantMemberStatus(tenantId);
  const removeMember = useRemoveTenantMember(tenantId);
  const revokeInvitation = useRevokeTenantInvitation(tenantId);
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const members = membersQuery.data ?? [];
  const invitations = invitationsQuery.data ?? [];

  if (membersQuery.isLoading || portalQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title="Tenant Members" />
        <Skeleton height="280px" />
      </Stack>
    );
  }

  const queryError = membersQuery.error ?? portalQuery.error;
  if (membersQuery.isError || portalQuery.isError) {
    if (isApiError(queryError) && queryError.code === "TENANT_NOT_FOUND") {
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
                  void portalQuery.refetch();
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

  const tenant = portalQuery.data;
  if (!tenant) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }

  const handleOpenInvite = () => {
    openModal({
      title: `Invite Member to ${tenant.name}`,
      content: (
        <InviteTenantMemberModalContent
          tenantId={tenant.id}
          tenantName={tenant.name}
          onCancel={closeModal}
        />
      ),
    });
  };

  const handleOpenChangeRole = (member: TenantMemberDto) => {
    openModal({
      title: `Change Tenant Role: ${member.name}`,
      content: (
        <ChangeTenantRoleModalContent
          tenantId={tenant.id}
          member={member}
          onCancel={closeModal}
        />
      ),
    });
  };

  const handleOpenOfficeAssignments = (member: TenantMemberDto) => {
    openModal({
      title: `Office Roles: ${member.name}`,
      content: (
        <ManageOfficeAssignmentsModalContent
          tenantId={tenant.id}
          member={member}
          onClose={closeModal}
        />
      ),
    });
  };

  const handleToggleSuspend = (member: TenantMemberDto) => {
    const nextStatus = member.status === "active" ? "suspended" : "active";
    const actionLabel = nextStatus === "suspended" ? "Suspend" : "Reactivate";
    confirmDialog({
      title: `${actionLabel} Member`,
      message: `${actionLabel} "${member.name}" (${member.email})?`,
      confirmText: actionLabel,
      confirmClass: nextStatus === "suspended" ? "btn-danger" : "btn-primary",
      onConfirm: async () => {
        try {
          await updateStatus.mutateAsync({
            membershipId: member.id,
            body: { status: nextStatus },
          });
          showToast(`Member "${member.name}" marked as ${nextStatus}.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : "Failed to update member status.", "danger");
        }
      },
    });
  };

  const handleRemoveMember = (member: TenantMemberDto) => {
    confirmDialog({
      title: "Remove Tenant Member",
      message: `Permanently remove "${member.name}" from this tenant? They will also be removed from all offices in this tenant.`,
      confirmText: "Remove Member",
      confirmClass: "btn-danger",
      onConfirm: async () => {
        try {
          await removeMember.mutateAsync(member.id);
          showToast(`Removed "${member.name}" from tenant.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : "Failed to remove member.", "danger");
        }
      },
    });
  };

  const handleRevokeInvitation = (inv: TenantInvitationDto) => {
    confirmDialog({
      title: "Revoke Invitation",
      message: `Revoke the pending invitation for ${inv.email}?`,
      confirmText: "Revoke",
      confirmClass: "btn-danger",
      onConfirm: async () => {
        try {
          await revokeInvitation.mutateAsync(inv.id);
          showToast(`Revoked invitation for ${inv.email}.`, "info");
        } catch (err) {
          showToast(isApiError(err) ? err.message : "Failed to revoke invitation.", "danger");
        }
      },
    });
  };

  return (
    <Stack direction="vertical" gap="5">
      <PageHeader
        title="Tenant Members"
        actions={
          canInvite ? (
            <Button
              id="btn-add-tenant-member"
              variant="primary"
              leftIcon={<QrewIcon name="plus" />}
              onClick={handleOpenInvite}
            >
              Invite Member
            </Button>
          ) : undefined
        }
      />

      <Section variant="surface">
        {members.length === 0 ? (
          <EmptyState
            title="No members in this tenant"
            description="Invite staff members to this organization to assign roles and office access."
            action={
              canInvite ? (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<QrewIcon name="plus" />}
                  onClick={handleOpenInvite}
                >
                  Invite Member
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Email</th>
                  <th scope="col">Tenant Role</th>
                  <th scope="col">Office Roles</th>
                  <th scope="col">Status</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const activeOffices = m.officeAssignments.filter((a) => a.status === "active");
                  return (
                    <tr key={m.id}>
                      <td>
                        <Stack direction="vertical" gap="0-5">
                          <strong>{m.name}</strong>
                          <Badge variant={m.accountType === "universal" ? "info" : "neutral"}>
                            {m.accountType === "universal" ? "Universal" : "Tenant Staff"}
                          </Badge>
                        </Stack>
                      </td>
                      <td>{m.email}</td>
                      <td>
                        <RoleBadge roleName={m.roleName} level="tenant" />
                      </td>
                      <td>
                        {activeOffices.length === 0 ? (
                          <Badge variant="neutral">None</Badge>
                        ) : (
                          <Stack direction="horizontal" gap="1" wrap>
                            {activeOffices.map((a) => (
                              <Badge key={a.id} variant="accent">
                                {a.officeName}: {a.roleName}
                              </Badge>
                            ))}
                          </Stack>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={formatLifecycleLabel(m.status)} />
                      </td>
                      <td>{formatIsoDate(m.createdAt)}</td>
                      <td>
                        <div className={styles.actionsCell}>
                          {canAssignRole ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenChangeRole(m)}
                            >
                              Role
                            </Button>
                          ) : null}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleOpenOfficeAssignments(m)}
                          >
                            Offices
                          </Button>
                          {canRemove ? (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleToggleSuspend(m)}
                              >
                                {m.status === "active" ? "Suspend" : "Activate"}
                              </Button>
                              <Button
                                variant="danger-soft"
                                size="sm"
                                iconOnly
                                title="Remove Member"
                                aria-label={`Remove ${m.name}`}
                                onClick={() => handleRemoveMember(m)}
                              >
                                <QrewIcon name="trash" />
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <TenantInvitationsSection
        invitations={invitations}
        isLoading={invitationsQuery.isLoading}
        isError={invitationsQuery.isError}
        error={invitationsQuery.error}
        canRevokeInvite={canRevokeInvite}
        onRevokeInvitation={handleRevokeInvitation}
      />
    </Stack>
  );
}
