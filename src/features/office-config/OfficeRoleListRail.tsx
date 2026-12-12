"use client";

import React from "react";
import { Badge, Button, QrewIcon } from "@/components/ui";
import type { OfficeAssignmentDto, RoleDto } from "@/contracts";
import { roleColorFromKey } from "./office-roles-helpers";
import styles from "./OfficeRolesPermissionsView.module.css";

interface OfficeRoleListRailProps {
  readonly roles: readonly RoleDto[];
  readonly assignments: readonly OfficeAssignmentDto[];
  readonly selectedRoleId: string | null;
  readonly canCreate: boolean;
  readonly onSelectRole: (roleId: string) => void;
  readonly onOpenCreateModal: () => void;
}

export function OfficeRoleListRail({
  roles,
  assignments,
  selectedRoleId,
  canCreate,
  onSelectRole,
  onOpenCreateModal,
}: OfficeRoleListRailProps) {
  const systemRoles = roles.filter((r) => r.isSystem);
  const customRoles = roles.filter((r) => !r.isSystem);

  function renderRoleButton(role: RoleDto) {
    const active = role.id === selectedRoleId;
    const memberCount = assignments.filter(
      (a) =>
        a.status === "active" &&
        (a.roleId === role.id || a.customRoles.some((cr) => cr.id === role.id))
    ).length;

    return (
      <Button
        key={role.id}
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onSelectRole(role.id)}
        className={`${styles.roleItem}${active ? ` ${styles.roleItemActive}` : ""}`}
        data-testid={`office-role-item-${role.key}`}
      >
        <span className={styles.roleItemMain}>
          <span
            className={styles.roleDot}
            style={{ "--local-role-color": roleColorFromKey(role.key) }}
            aria-hidden="true"
          />
          <span className={styles.roleMeta}>
            <span className={styles.roleName}>{role.name}</span>
            <span className={styles.roleSub}>{memberCount} assigned</span>
          </span>
        </span>
        {role.isSystem ? (
          <Badge variant="neutral">
            <QrewIcon name="lock" size={11} />
          </Badge>
        ) : null}
      </Button>
    );
  }

  return (
    <aside className={styles.rail}>
      {canCreate ? (
        <Button
          type="button"
          variant="primary"
          onClick={onOpenCreateModal}
          data-testid="create-office-role-btn"
        >
          <QrewIcon name="plus" size={14} />
          <span>New Role</span>
        </Button>
      ) : null}

      <div>
        <div className={styles.railGroupLabel}>System Roles ({systemRoles.length})</div>
        <div className={styles.railList}>{systemRoles.map(renderRoleButton)}</div>
      </div>

      <div>
        <div className={styles.railGroupLabel}>Custom Roles ({customRoles.length})</div>
        {customRoles.length === 0 ? (
          <p className={styles.emptyRoleCount}>No custom roles created yet.</p>
        ) : (
          <div className={styles.railList}>{customRoles.map(renderRoleButton)}</div>
        )}
      </div>
    </aside>
  );
}
