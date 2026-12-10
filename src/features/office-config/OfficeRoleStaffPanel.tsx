"use client";

import React from "react";
import { Badge, Button, EmptyState, QrewIcon, Select, Stack } from "@/components/ui";
import type {
  OfficeEligibleMemberDto,
  OfficeRoleDto,
  OfficeRoleStaffMemberDto,
} from "@/contracts";
import styles from "./OfficeRolesPermissionsView.module.css";

interface OfficeRoleStaffPanelProps {
  readonly officeName: string;
  readonly activeRole: OfficeRoleDto;
  readonly allRoles: readonly OfficeRoleDto[];
  readonly roleStaffMembers: readonly OfficeRoleStaffMemberDto[];
  readonly eligibleTenantMembers: readonly OfficeEligibleMemberDto[];
  readonly selectedCandidateId: string;
  readonly isMutating: boolean;
  readonly onSelectedCandidateChange: (userId: string) => void;
  readonly onAssignCandidate: () => void;
  readonly onReassignMember: (userId: string, roleId: string) => void;
  readonly onRemoveMember: (userId: string) => void;
}

export function OfficeRoleStaffPanel({
  officeName,
  activeRole,
  allRoles,
  roleStaffMembers,
  eligibleTenantMembers,
  selectedCandidateId,
  isMutating,
  onSelectedCandidateChange,
  onAssignCandidate,
  onReassignMember,
  onRemoveMember,
}: OfficeRoleStaffPanelProps) {
  return (
    <Stack direction="vertical" gap="4">
      <div className={styles.assignRow}>
        <div className={styles.assignSelectWrap}>
          <Select
            label="Assign Parent Tenant Member"
            value={selectedCandidateId}
            disabled={eligibleTenantMembers.length === 0 || isMutating}
            options={
              eligibleTenantMembers.length === 0
                ? [
                    {
                      value: "",
                      label: "All eligible parent tenant members already assigned in this office",
                    },
                  ]
                : eligibleTenantMembers.map((tm) => ({
                    value: tm.userId,
                    label: `${tm.name} (${tm.tenantRole})`,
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

      {roleStaffMembers.length === 0 ? (
        <EmptyState
          size="sm"
          title={`No members assigned to ${activeRole.name}`}
          description={`No staff members in ${officeName} currently hold this role.`}
        />
      ) : (
        <div className={styles.staffList}>
          {roleStaffMembers.map((member) => (
            <div key={member.userId} className={styles.staffCard}>
              <div className={styles.staffIdentity}>
                <div
                  className={styles.staffAvatar}
                  style={{ "--local-role-color": activeRole.color }}
                  aria-hidden="true"
                >
                  {(member.name[0] || "U").toUpperCase()}
                </div>
                <div className={styles.staffMeta}>
                  <span className={styles.staffName}>{member.name}</span>
                  <span className={styles.staffEmail}>{member.email}</span>
                </div>
                {member.tenantRole ? <Badge variant="neutral">{member.tenantRole}</Badge> : null}
              </div>

              <div className={styles.staffActions}>
                <Select
                  aria-label={`Change role for ${member.name}`}
                  value={activeRole.id}
                  disabled={isMutating}
                  options={allRoles.map((r) => ({ value: r.id, label: r.name }))}
                  onChange={(e) => onReassignMember(member.userId, e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={isMutating}
                  onClick={() => onRemoveMember(member.userId)}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Stack>
  );
}
