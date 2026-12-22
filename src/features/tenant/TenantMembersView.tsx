"use client";

import React, { useMemo } from "react";
import {
  API_MODE,
  isApiError,
  usePlatformTenantDomains,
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
import { useTerms } from "@/lib/terms";

export function TenantMembersView({
  tenantId,
  tenantSlug,
}: {
  tenantId: string;
  tenantSlug: string;
}) {
  const terms = useTerms();
  const tenantScope = useMemo(() => ({ type: "tenant" as const, tenantId }), [tenantId]);
  const canInvite = useCan("tenant.member.invite", tenantScope).allowed;
  const canRevokeInvite = useCan("tenant.member.revoke_invite", tenantScope).allowed;
  const canAssignRole = useCan("tenant.member.assign_role", tenantScope).allowed;
  const canRemove = useCan("tenant.member.remove", tenantScope).allowed;

  const membersQuery = useTenantMembers(tenantId);
  const invitationsQuery = useTenantInvitations(tenantId);
  const portalQuery = useTenantPortalSummary(tenantSlug);
  const domainsQuery = usePlatformTenantDomains(tenantId, {
    enabled: API_MODE !== "http" && canInvite,
  });
  const updateStatus = useUpdateTenantMemberStatus(tenantId);
  const removeMember = useRemoveTenantMember(tenantId);
  const revokeInvitation = useRevokeTenantInvitation(tenantId);
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const members = membersQuery.data ?? [];
  const invitations = invitationsQuery.data ?? [];

  if (membersQuery.isLoading || portalQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title={`${terms.Tenant} ${terms.Members}`} />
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
        <PageHeader title={`${terms.Tenant} ${terms.Members}`} />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : `Unable to load ${terms.tenant} ${terms.members}`}
          description={
            isApiError(queryError)
              ? queryError.message
              : `An unexpected error occurred while loading ${terms.tenant} ${terms.members}.`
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
      title: `Invite ${terms.Member} to ${tenant.name}`,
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
      title: `Change ${terms.Tenant} Role: ${member.name}`,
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
      title: `${terms.Office} Roles: ${member.name}`,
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
      title: `${actionLabel} ${terms.Member}`,
      message: `${actionLabel} "${member.name}" (${member.email})?`,
      confirmText: actionLabel,
      confirmClass: nextStatus === "suspended" ? "btn-danger" : "btn-primary",
      onConfirm: async () => {
        try {
          await updateStatus.mutateAsync({
            membershipId: member.id,
            body: { status: nextStatus },
          });
          showToast(`${terms.Member} "${member.name}" marked as ${nextStatus}.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : `Failed to update ${terms.member} status.`, "danger");
        }
      },
    });
  };

  const handleRemoveMember = (member: TenantMemberDto) => {
    confirmDialog({
      title: `Remove ${terms.Tenant} ${terms.Member}`,
      message: `Permanently remove "${member.name}" from this ${terms.tenant}? They will also be removed from all ${terms.offices} in this ${terms.tenant}.`,
      confirmText: `Remove ${terms.Member}`,
      confirmClass: "btn-danger",
      onConfirm: async () => {
        try {
          await removeMember.mutateAsync(member.id);
          showToast(`Removed "${member.name}" from ${terms.tenant}.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : `Failed to remove ${terms.member}.`, "danger");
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
        title={`${terms.Tenant} ${terms.Members}`}
        actions={
          canInvite ? (
            <Button
              id="btn-add-tenant-member"
              variant="primary"
              leftIcon={<QrewIcon name="plus" />}
              onClick={handleOpenInvite}
            >
              Invite {terms.Member}
            </Button>
          ) : undefined
        }
      />

      {API_MODE !== "http" && canInvite && domainsQuery.data && !domainsQuery.data.inviteReadiness.ready ? (
        <Alert
          variant="warning"
          title="Custom address or email sender not ready"
          description={
            !domainsQuery.data.inviteReadiness.hasActiveDomain &&
            !domainsQuery.data.inviteReadiness.emailVerified
              ? "No custom address is active and email sending is not verified yet. Invitations will use the default Qrew address and sender until setup is complete."
              : !domainsQuery.data.inviteReadiness.hasActiveDomain
                ? "No custom address is active yet. Invitation links will use the default Qrew address until an address is activated."
                : "Email sending is not verified yet. Invitations will be sent from the default Qrew sender until email verification completes."
          }
        />
      ) : null}

      <Section variant="surface">
        {members.length === 0 ? (
          <EmptyState
            title={`No ${terms.members} in this ${terms.tenant}`}
            description={`Invite staff ${terms.members} to this organization to assign roles and ${terms.office} access.`}
            action={
              canInvite ? (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<QrewIcon name="plus" />}
                  onClick={handleOpenInvite}
                >
                  Invite {terms.Member}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">{terms.Member}</th>
                  <th scope="col">Email</th>
                  <th scope="col">{terms.Tenant} Role</th>
                  <th scope="col">{terms.Office} Roles</th>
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
                            {m.accountType === "universal" ? "Universal" : `${terms.Tenant} Staff`}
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
                                {a.officeName}: {a.roleName ?? "No role"}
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
                            {terms.Offices}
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
                                title={`Remove ${terms.Member}`}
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
