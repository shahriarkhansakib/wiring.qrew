"use client";

import React, { useMemo, useState } from "react";
import { Badge, Button, EmptyState, QrewIcon, Select, Stack } from "@/components/ui";
import type { OfficeAssignmentDto, RoleDto, TenantMemberDto } from "@/contracts";
import { roleColorFromKey } from "./office-roles-helpers";
import styles from "./OfficeRolesPermissionsView.module.css";
import { useTerms } from "@/lib/terms";

interface OfficeRoleStaffPanelProps {
  readonly officeName: string;
  readonly activeRole: RoleDto;
  readonly allRoles: readonly RoleDto[];
  readonly allAssignments: readonly OfficeAssignmentDto[];
  readonly roleAssignments: readonly OfficeAssignmentDto[];
  readonly eligibleTenantMembers: readonly TenantMemberDto[];
  readonly selectedCandidateId: string;
  readonly canAddMember: boolean;
  readonly canAssignRole: boolean;
  readonly canRemoveMember: boolean;
  readonly isMutating: boolean;
  readonly onSelectedCandidateChange: (membershipId: string) => void;
  readonly onAssignCandidate: () => void;
  readonly onReassignMember: (assignmentId: string, roleId: string) => void;
  readonly onRevokeAssignment: (assignmentId: string) => void;
  readonly onAttachCustomRole: (assignmentId: string, roleId: string) => void;
  readonly onDetachCustomRole: (assignmentId: string, roleId: string) => void;
}

export function OfficeRoleStaffPanel({
  officeName,
  activeRole,
  allRoles,
  allAssignments,
  roleAssignments,
  eligibleTenantMembers,
  selectedCandidateId,
  canAddMember,
  canAssignRole,
  canRemoveMember,
  isMutating,
  onSelectedCandidateChange,
  onAssignCandidate,
  onReassignMember,
  onRevokeAssignment,
  onAttachCustomRole,
  onDetachCustomRole,
}: OfficeRoleStaffPanelProps) {
  const terms = useTerms();
  const [attachAssignmentId, setAttachAssignmentId] = useState("");
  const isCustomRole = !activeRole.isSystem;

  const attachableAssignments = useMemo(() => {
    if (!isCustomRole) return [];
    return allAssignments.filter(
      (a) =>
        a.status === "active" &&
        a.roleId !== activeRole.id &&
        !a.customRoles.some((cr) => cr.id === activeRole.id)
    );
  }, [allAssignments, activeRole.id, isCustomRole]);

  const resolvedAttachId = attachableAssignments.some((a) => a.id === attachAssignmentId)
    ? attachAssignmentId
    : (attachableAssignments[0]?.id ?? "");

  return (
    <Stack direction="vertical" gap="4">
      {canAddMember ? (
        <div className={styles.assignRow}>
          <div className={styles.assignSelectWrap}>
            <Select
              label={`Assign Parent ${terms.Tenant} ${terms.Member}`}
              value={selectedCandidateId}
              disabled={eligibleTenantMembers.length === 0 || isMutating}
              options={
                eligibleTenantMembers.length === 0
                  ? [
                      {
                        value: "",
                        label: `All eligible parent ${terms.tenant} ${terms.members} already assigned in this ${terms.office}`,
                      },
                    ]
                  : eligibleTenantMembers.map((tm) => ({
                      value: tm.id,
                      label: `${tm.name} (${tm.roleName})`,
                    }))
              }
              onChange={(e) => onSelectedCandidateChange(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="primary"
            disabled={eligibleTenantMembers.length === 0 || !selectedCandidateId}
            loading={isMutating}
            onClick={onAssignCandidate}
          >
            <QrewIcon name="plus" size={14} />
            <span>Assign to {activeRole.name}</span>
          </Button>
        </div>
      ) : null}

      {isCustomRole && canAssignRole ? (
        <div className={styles.assignRow}>
          <div className={styles.assignSelectWrap}>
            <Select
              label="Attach Custom Role to Assigned Staff"
              value={resolvedAttachId}
              disabled={attachableAssignments.length === 0 || isMutating}
              options={
                attachableAssignments.length === 0
                  ? [{ value: "", label: `All assigned ${terms.office} staff already hold this role` }]
                  : attachableAssignments.map((a) => ({
                      value: a.id,
                      label: `${a.userName} (${a.roleName})`,
                    }))
              }
              onChange={(e) => setAttachAssignmentId(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={!resolvedAttachId || isMutating}
            loading={isMutating}
            onClick={() => onAttachCustomRole(resolvedAttachId, activeRole.id)}
          >
            <QrewIcon name="plus" size={14} />
            <span>Attach role</span>
          </Button>
        </div>
      ) : null}

      {roleAssignments.length === 0 ? (
        <EmptyState
          size="sm"
          title={`No ${terms.members} assigned to ${activeRole.name}`}
          description={`No staff ${terms.members} in ${officeName} currently hold this role.`}
        />
      ) : (
        <div className={styles.staffList}>
          {roleAssignments.map((assignment) => {
            const isAttachedCustom = assignment.customRoles.some((cr) => cr.id === activeRole.id);
            return (
              <div key={assignment.id} className={styles.staffCard}>
                <div className={styles.staffIdentity}>
                  <div
                    className={styles.staffAvatar}
                    style={{ "--local-role-color": roleColorFromKey(activeRole.key) }}
                    aria-hidden="true"
                  >
                    {(assignment.userName[0] || "U").toUpperCase()}
                  </div>
                  <div className={styles.staffMeta}>
                    <span className={styles.staffName}>{assignment.userName}</span>
                    <span className={styles.staffEmail}>{assignment.userEmail}</span>
                  </div>
                  <Badge variant={isAttachedCustom ? "accent" : "neutral"}>
                    {isAttachedCustom ? "Attached custom" : "Base role"}
                  </Badge>
                </div>

                <div className={styles.staffActions}>
                  {isAttachedCustom ? (
                    canAssignRole ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={isMutating}
                        onClick={() => onDetachCustomRole(assignment.id, activeRole.id)}
                      >
                        Detach
                      </Button>
                    ) : null
                  ) : (
                    <>
                      {canAssignRole ? (
                        <Select
                          aria-label={`Change role for ${assignment.userName}`}
                          value={assignment.roleId}
                          disabled={isMutating}
                          options={allRoles.map((r) => ({ value: r.id, label: r.name }))}
                          onChange={(e) => onReassignMember(assignment.id, e.target.value)}
                        />
                      ) : null}
                      {canRemoveMember ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={isMutating}
                          onClick={() => onRevokeAssignment(assignment.id)}
                        >
                          Remove
                        </Button>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Stack>
  );
}
