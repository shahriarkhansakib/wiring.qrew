"use client";

import React, { useMemo, useState } from "react";
import { Badge, Button, EmptyState, QrewIcon, Select, Stack } from "@/components/ui";
import type { RoleDto, TenantMemberDto } from "@/contracts";
import styles from "./TenantRolesView.module.css";

interface TenantRoleMembersTabProps {
  readonly selectedRole: RoleDto;
  readonly tenantRoles: readonly RoleDto[];
  readonly members: readonly TenantMemberDto[];
  readonly canAssignRoles: boolean;
  readonly isSubmitting: boolean;
  readonly onUpdateMemberBaseRole: (membershipId: string, roleId: string) => void;
  readonly onAttachCustomRole: (membershipId: string, roleId: string) => void;
  readonly onDetachCustomRole: (membershipId: string, roleId: string) => void;
}

export function TenantRoleMembersTab({
  selectedRole,
  tenantRoles,
  members,
  canAssignRoles,
  isSubmitting,
  onUpdateMemberBaseRole,
  onAttachCustomRole,
  onDetachCustomRole,
}: TenantRoleMembersTabProps) {
  const [selectedMembershipId, setSelectedMembershipId] = useState("");
  const isCustomTenantRole = !selectedRole.isSystem && selectedRole.scopeType === "tenant";

  const roleMembers = useMemo(() => {
    const normalizedName = selectedRole.name.trim().toLowerCase();
    return members.filter(
      (m) =>
        m.roleId === selectedRole.id ||
        m.tenantRole.trim().toLowerCase() === normalizedName ||
        (m.customRoles ?? []).some((cr) => cr.id === selectedRole.id)
    );
  }, [members, selectedRole]);

  const attachableMembers = useMemo(() => {
    if (!isCustomTenantRole) return [];
    const normalizedName = selectedRole.name.trim().toLowerCase();
    return members.filter(
      (m) =>
        m.roleId !== selectedRole.id &&
        m.tenantRole.trim().toLowerCase() !== normalizedName &&
        !(m.customRoles ?? []).some((cr) => cr.id === selectedRole.id)
    );
  }, [isCustomTenantRole, members, selectedRole]);

  const resolvedMembershipId = attachableMembers.some((m) => m.id === selectedMembershipId)
    ? selectedMembershipId
    : (attachableMembers[0]?.id ?? "");

  if (selectedRole.scopeType === "office") {
    return (
      <EmptyState
        size="sm"
        title="Office-scoped role"
        description="Assign office-scoped roles from Office Config -> Roles & Permissions."
      />
    );
  }

  return (
    <Stack direction="vertical" gap="4">
      {isCustomTenantRole && canAssignRoles ? (
        <div className={styles.permsToolbar}>
          <div className={styles.permsSearch}>
            <Select
              label="Attach custom role to member"
              value={resolvedMembershipId}
              disabled={attachableMembers.length === 0 || isSubmitting}
              options={
                attachableMembers.length === 0
                  ? [{ value: "", label: "All tenant members already hold this role" }]
                  : attachableMembers.map((m) => ({
                      value: m.id,
                      label: `${m.user.name} (${m.tenantRole})`,
                    }))
              }
              onChange={(e) => setSelectedMembershipId(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={!resolvedMembershipId || isSubmitting}
            loading={isSubmitting}
            onClick={() => onAttachCustomRole(resolvedMembershipId, selectedRole.id)}
          >
            <QrewIcon name="plus" size={14} />
            <span>Attach role</span>
          </Button>
        </div>
      ) : null}

      {roleMembers.length === 0 ? (
        <EmptyState
          size="sm"
          title={`No members hold ${selectedRole.name}`}
          description="Assign this role as a member's base role or attach it as an additional custom role."
        />
      ) : (
        <ul className={styles.permList}>
          {roleMembers.map((member) => {
            const isAttached = (member.customRoles ?? []).some((cr) => cr.id === selectedRole.id);
            const currentBaseRoleId =
              member.roleId ??
              tenantRoles.find(
                (r) => r.name.trim().toLowerCase() === member.tenantRole.trim().toLowerCase()
              )?.id ??
              "";
            return (
              <li key={member.id} className={styles.permRow}>
                <div className={styles.permText}>
                  <div className={styles.permTitleRow}>
                    <span className={styles.permTitle}>{member.user.name}</span>
                    <Badge variant={isAttached ? "accent" : "neutral"}>
                      {isAttached ? "Attached custom" : "Base role"}
                    </Badge>
                  </div>
                  <code className={styles.permKey}>{member.user.email}</code>
                </div>
                {canAssignRoles ? (
                  <div className={styles.editorActions}>
                    {isAttached ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={isSubmitting}
                        onClick={() => onDetachCustomRole(member.id, selectedRole.id)}
                      >
                        Detach
                      </Button>
                    ) : (
                      <Select
                        aria-label={`Change base role for ${member.user.name}`}
                        value={currentBaseRoleId}
                        disabled={isSubmitting}
                        options={tenantRoles
                          .filter((r) => r.scopeType === "tenant")
                          .map((r) => ({ value: r.id, label: r.name }))}
                        onChange={(e) => onUpdateMemberBaseRole(member.id, e.target.value)}
                      />
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Stack>
  );
}
