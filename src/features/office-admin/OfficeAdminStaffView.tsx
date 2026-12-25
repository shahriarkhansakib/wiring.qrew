"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useAssignOfficeMember,
  useAttachOfficeCustomRole,
  useDetachOfficeCustomRole,
  useOfficeMembers,
  useOfficeRoles,
  useTenantMembers,
  useUpdateOfficeAssignment,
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
  Section,
  Select,
  Skeleton,
  Stack,
} from "@/components/ui";
import { roleColorFromKey } from "@/lib/role-colors";
import { OFFICE_OWNER_ROLE } from "@/lib/built-in-roles";
import { NO_ROLE_LABEL, roleSelectState } from "@/lib/role-options";
import { useTerms } from "@/lib/terms";
import styles from "./OfficeAdminStaffView.module.css";
import { OfficeInvitationsSection } from "./OfficeInvitationsSection";
import { TransferOwnershipButton } from "./TransferOfficeOwnershipModal";

export function OfficeAdminStaffView({
  tenantId,
  officeId,
}: {
  readonly tenantId: string;
  readonly officeId: string;
}) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canAddMember = useCan("office.member.add", officeScope).allowed;
  const canAssignRole = useCan("office.member.assign_role", officeScope).allowed;
  const canUpdateMember = useCan("office.member.update", officeScope).allowed;
  const canRemoveMember = useCan("office.member.remove", officeScope).allowed;

  const membersQuery = useOfficeMembers(tenantId, officeId);
  const rolesQuery = useOfficeRoles(tenantId, officeId);
  const tenantMembersQuery = useTenantMembers(canAddMember ? tenantId : "");

  const assignMember = useAssignOfficeMember(tenantId, officeId);
  const updateAssignment = useUpdateOfficeAssignment(tenantId, officeId);
  const attachCustomRole = useAttachOfficeCustomRole(tenantId, officeId);
  const detachCustomRole = useDetachOfficeCustomRole(tenantId, officeId);

  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [attachRoleByAssignment, setAttachRoleByAssignment] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const customRoles = useMemo(() => roles.filter((r) => !r.isSystem), [roles]);
  const assignments = useMemo(
    () => (membersQuery.data ?? []).filter((a) => a.status === "active"),
    [membersQuery.data]
  );

  const eligibleTenantMembers = useMemo(() => {
    const assignedUserIds = new Set(assignments.map((a) => a.userId).filter(Boolean));
    const assignedMembershipIds = new Set(assignments.map((a) => a.membershipId));
    return (tenantMembersQuery.data ?? []).filter(
      (tm) =>
        tm.status === "active" &&
        !assignedMembershipIds.has(tm.id) &&
        !(tm.userId && assignedUserIds.has(tm.userId))
    );
  }, [assignments, tenantMembersQuery.data]);

  const resolvedCandidateId = eligibleTenantMembers.some((tm) => tm.id === selectedCandidateId)
    ? selectedCandidateId
    : (eligibleTenantMembers[0]?.id ?? "");


  const isMutating =
    assignMember.isPending ||
    updateAssignment.isPending ||
    attachCustomRole.isPending ||
    detachCustomRole.isPending;

  if (membersQuery.isLoading || rolesQuery.isLoading || (canAddMember && tenantMembersQuery.isLoading)) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title={t.Members}
          description={`Assign roles and manage who can use this ${t.office}.`}
        />
        <Skeleton height="280px" />
      </Stack>
    );
  }

  const queryError = membersQuery.error ?? rolesQuery.error;
  if (membersQuery.isError || rolesQuery.isError) {
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title={t.Members}
          description={`Assign roles and manage who can use this ${t.office}.`}
        />
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : `Unable to load ${t.office} ${t.members}`}
          description={isApiError(queryError) ? queryError.message : `Could not load ${t.office} ${t.members}.`}
          action={
            isForbidden ? undefined : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void membersQuery.refetch();
                  void rolesQuery.refetch();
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

  async function handleAssignCandidate() {
    if (!resolvedCandidateId || !canAddMember) return;
    setActionError(null);
    try {
      await assignMember.mutateAsync({
        membershipId: resolvedCandidateId,
        roleId: selectedRoleId || null,
      });
      showToast(`Assigned ${t.member} to ${t.office}`, "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : `Could not assign ${t.member}.`;
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  async function handleReassignRole(assignmentId: string, roleId: string) {
    setActionError(null);
    try {
      await updateAssignment.mutateAsync({ assignmentId, body: { roleId: roleId || null } });
      showToast(`Updated ${t.member} role`, "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : `Could not update ${t.member} role.`;
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  async function handleRevoke(assignmentId: string) {
    setActionError(null);
    try {
      await updateAssignment.mutateAsync({ assignmentId, body: { status: "revoked" } });
      showToast(`Removed ${t.member} from ${t.office}`, "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : `Could not remove ${t.member}.`;
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  async function handleAttachCustom(assignmentId: string, roleId: string) {
    if (!roleId) return;
    setActionError(null);
    try {
      await attachCustomRole.mutateAsync({ assignmentId, body: { roleId } });
      showToast("Attached custom role", "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : "Could not attach custom role.";
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  async function handleDetachCustom(assignmentId: string, roleId: string) {
    setActionError(null);
    try {
      await detachCustomRole.mutateAsync({ assignmentId, roleId });
      showToast("Detached custom role", "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : "Could not detach custom role.";
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={t.Members}
        description={`Assign roles and manage who can use this ${t.office}.`}
      />

      {actionError ? (
        <Alert variant="danger" title="Action failed" description={actionError} />
      ) : null}

      {canAddMember ? (
        <Section
          variant="surface"
          title={`Assign ${t.Tenant} ${t.Member}`}
          description={`Add an active ${t.tenant} ${t.member} to this ${t.office} with a base role.`}
        >
          <div className={styles.assignGrid}>
            <Select
              label={`${t.Tenant} ${t.Member}`}
              value={resolvedCandidateId}
              disabled={eligibleTenantMembers.length === 0 || isMutating}
              options={
                eligibleTenantMembers.length === 0
                  ? [{ value: "", label: `All active ${t.tenant} ${t.members} are already assigned` }]
                  : eligibleTenantMembers.map((tm) => ({
                      value: tm.id,
                      label: `${tm.name} (${tm.roleName ?? NO_ROLE_LABEL})`,
                    }))
              }
              onChange={(e) => setSelectedCandidateId(e.target.value)}
            />
            <Select
              label="Base Role"
              value={selectedRoleId}
              disabled={isMutating}
              options={roleSelectState(roles).options}
              onChange={(e) => setSelectedRoleId(e.target.value)}
            />
            <Button
              type="button"
              variant="primary"
              disabled={!resolvedCandidateId}
              loading={isMutating}
              onClick={() => void handleAssignCandidate()}
            >
              <QrewIcon name="plus" size={14} />
              <span>Assign</span>
            </Button>
          </div>
        </Section>
      ) : null}

      <Section
        variant="surface"
        title={`Assigned ${t.Members} (${assignments.length})`}
        description={`Change a role, or add custom roles.`}
      >
        {assignments.length === 0 ? (
          <EmptyState
            icon="users"
            title={`No ${t.members} assigned to this ${t.office}`}
            description={`Assign a ${t.tenant} ${t.member} above to grant ${t.office} access.`}
          />
        ) : (
          <div className={styles.staffList}>
            {assignments.map((assignment) => {
              const isOwner = assignment.roleKey === OFFICE_OWNER_ROLE.key;
              const attachableCustom = customRoles.filter(
                (r) =>
                  r.id !== assignment.roleId &&
                  !assignment.customRoles.some((cr) => cr.id === r.id)
              );
              const selectedAttachId =
                attachRoleByAssignment[assignment.id] &&
                attachableCustom.some((r) => r.id === attachRoleByAssignment[assignment.id])
                  ? attachRoleByAssignment[assignment.id]
                  : (attachableCustom[0]?.id ?? "");

              return (
                <div key={assignment.id} className={styles.staffCard}>
                  <div className={styles.staffIdentity}>
                    <div
                      className={styles.staffAvatar}
                      style={{ "--local-role-color": roleColorFromKey(assignment.roleKey ?? "") }}
                      aria-hidden="true"
                    >
                      {(assignment.userName[0] || "U").toUpperCase()}
                    </div>
                    <div className={styles.staffMeta}>
                      <span className={styles.staffName}>{assignment.userName}</span>
                      <span className={styles.staffEmail}>{assignment.userEmail}</span>
                      {assignment.customRoles.length > 0 ? (
                        <div className={styles.customRolesRow}>
                          {assignment.customRoles.map((cr) => (
                            <Badge key={cr.id} variant="accent">
                              {cr.name}
                              {canAssignRole ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  aria-label={`Detach ${cr.name} from ${assignment.userName}`}
                                  disabled={isMutating}
                                  onClick={() => void handleDetachCustom(assignment.id, cr.id)}
                                >
                                  ×
                                </Button>
                              ) : null}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className={styles.staffControls}>
                    {isOwner ? (
                      <Badge variant="accent">{OFFICE_OWNER_ROLE.name}</Badge>
                    ) : canAssignRole || canUpdateMember ? (
                      <div className={styles.roleSelectWrap}>
                        <Select
                          label="Base role"
                          aria-label={`Base role for ${assignment.userName}`}
                          value={assignment.roleId ?? ""}
                          disabled={isMutating}
                          options={roleSelectState(roles, assignment.roleId).options}
                          onChange={(e) => void handleReassignRole(assignment.id, e.target.value)}
                        />
                      </div>
                    ) : (
                      <Badge variant="neutral">{assignment.roleName ?? NO_ROLE_LABEL}</Badge>
                    )}

                    {!isOwner && canAssignRole && attachableCustom.length > 0 ? (
                      <div className={styles.attachRow}>
                        <Select
                          label="Attach custom role"
                          aria-label={`Attach custom role to ${assignment.userName}`}
                          value={selectedAttachId}
                          disabled={isMutating}
                          options={attachableCustom.map((r) => ({ value: r.id, label: r.name }))}
                          onChange={(e) =>
                            setAttachRoleByAssignment((prev) => ({
                              ...prev,
                              [assignment.id]: e.target.value,
                            }))
                          }
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={!selectedAttachId || isMutating}
                          onClick={() => void handleAttachCustom(assignment.id, selectedAttachId)}
                        >
                          Attach
                        </Button>
                      </div>
                    ) : null}

                    {isOwner ? (
                      <TransferOwnershipButton
                        tenantId={tenantId}
                        officeId={officeId}
                        owner={assignment}
                        assignments={assignments}
                        disabled={isMutating}
                      />
                    ) : null}

                    {!isOwner && canRemoveMember ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={isMutating}
                        onClick={() => void handleRevoke(assignment.id)}
                      >
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <OfficeInvitationsSection tenantId={tenantId} officeId={officeId} roles={roles} canAddMember={canAddMember} />
    </Stack>
  );
}
