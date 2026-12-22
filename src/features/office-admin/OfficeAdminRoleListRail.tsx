"use client";

import React from "react";
import { Badge, Button, QrewIcon } from "@/components/ui";
import type { RoleDto } from "@/contracts";
import { roleColorFromKey } from "./office-admin-roles-helpers";
import styles from "./OfficeAdminRolesView.module.css";

interface OfficeAdminRoleListRailProps {
  readonly roles: readonly RoleDto[];
  readonly selectedRoleId: string | null;
  readonly canCreate: boolean;
  readonly onSelectRole: (roleId: string) => void;
  readonly onOpenCreateModal: () => void;
}

export function OfficeAdminRoleListRail({
  roles,
  selectedRoleId,
  canCreate,
  onSelectRole,
  onOpenCreateModal,
}: OfficeAdminRoleListRailProps) {
  const systemRoles = roles.filter((r) => r.isSystem);
  const customRoles = roles.filter((r) => !r.isSystem);

  function renderRoleButton(role: RoleDto, isSystem: boolean) {
    return (
      <Button
        key={role.id}
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onSelectRole(role.id)}
        className={`${styles.roleItem}${role.id === selectedRoleId ? ` ${styles.roleItemActive}` : ""}`}
      >
        <span className={styles.roleItemMain}>
          <span
            className={styles.roleDot}
            style={{ "--local-role-color": roleColorFromKey(role.key) }}
            aria-hidden="true"
          />
          <span className={styles.roleMeta}>
            <span className={styles.roleName}>{role.name}</span>
            <span className={styles.roleSub}>{role.permissions.length} permissions</span>
          </span>
        </span>
        {isSystem ? (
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
        <Button type="button" variant="primary" onClick={onOpenCreateModal}>
          <QrewIcon name="plus" size={14} />
          <span>New Role</span>
        </Button>
      ) : null}
      <div>
        <div className={styles.railGroupLabel}>System Roles ({systemRoles.length})</div>
        <div className={styles.railList}>
          {systemRoles.map((role) => renderRoleButton(role, true))}
        </div>
      </div>
      <div>
        <div className={styles.railGroupLabel}>Custom Roles ({customRoles.length})</div>
        {customRoles.length === 0 ? (
          <p className={styles.emptyRoleCount}>No custom roles created yet.</p>
        ) : (
          <div className={styles.railList}>
            {customRoles.map((role) => renderRoleButton(role, false))}
          </div>
        )}
      </div>
    </aside>
  );
}
