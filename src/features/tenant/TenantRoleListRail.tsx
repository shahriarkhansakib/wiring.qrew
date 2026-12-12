"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import type { RoleDto } from "@/contracts";
import { resolveRoleColor } from "./role-studio-utils";
import styles from "./TenantRolesView.module.css";

interface TenantRoleListRailProps {
  readonly roles: readonly RoleDto[];
  readonly filteredRoles: readonly RoleDto[];
  readonly selectedRoleId: string | null;
  readonly isCreating: boolean;
  readonly canCreate: boolean;
  readonly headerName: string;
  readonly headerColor: string;
  readonly roleSearch: string;
  readonly onRoleSearchChange: (value: string) => void;
  readonly onStartCreate: () => void;
  readonly onSelectRole: (role: RoleDto) => void;
}

export function TenantRoleListRail({
  filteredRoles,
  selectedRoleId,
  isCreating,
  canCreate,
  headerName,
  headerColor,
  roleSearch,
  onRoleSearchChange,
  onStartCreate,
  onSelectRole,
}: TenantRoleListRailProps) {
  const customRoles = filteredRoles.filter((r) => !r.isSystem);
  const systemRoles = filteredRoles.filter((r) => r.isSystem);

  function renderRoleItem(role: RoleDto) {
    const active = !isCreating && selectedRoleId === role.id;
    return (
      <li key={role.id}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onSelectRole(role)}
          className={`${styles.roleBtn}${active ? ` ${styles.roleBtnActive}` : ""}`}
          data-testid={`role-item-${role.key}`}
        >
          <span
            className={styles.roleDot}
            style={{ "--local-role-color": resolveRoleColor(role) }}
            aria-hidden="true"
          />
          <span className={styles.roleMeta}>
            <span className={styles.roleName}>{role.name}</span>
            <span className={styles.roleSub}>
              {role.scopeType} · {role.permissions.length} perms
            </span>
          </span>
          {role.isSystem ? (
            <span className={styles.lockIcon} aria-label="System preset">
              <QrewIcon name="lock" size={12} />
            </span>
          ) : null}
        </Button>
      </li>
    );
  }

  return (
    <aside className={styles.rail}>
      {canCreate ? (
        <Button
          type="button"
          variant="primary"
          onClick={onStartCreate}
          data-testid="create-role-btn"
        >
          <QrewIcon name="plus" size={15} />
          <span>Create role</span>
        </Button>
      ) : null}

      <Input
        type="text"
        size="md"
        aria-label="Filter roles"
        placeholder="Search roles"
        value={roleSearch}
        onChange={(e) => onRoleSearchChange(e.target.value)}
        leftIcon={<QrewIcon name="search" size={14} />}
      />

      <nav aria-label="Roles" className={styles.nav}>
        {isCreating ? (
          <div className={`${styles.roleBtn} ${styles.roleBtnActive}`}>
            <span
              className={styles.roleDot}
              style={{ "--local-role-color": headerColor }}
              aria-hidden="true"
            />
            <span className={styles.roleMeta}>
              <span className={styles.roleName}>{headerName}</span>
            </span>
          </div>
        ) : null}

        {customRoles.length > 0 ? (
          <div>
            <h3 className={styles.groupHeading}>Custom roles — {customRoles.length}</h3>
            <ul className={styles.roleList}>{customRoles.map(renderRoleItem)}</ul>
          </div>
        ) : null}

        {systemRoles.length > 0 ? (
          <div>
            <h3 className={styles.groupHeading}>System presets — {systemRoles.length}</h3>
            <ul className={styles.roleList}>{systemRoles.map(renderRoleItem)}</ul>
          </div>
        ) : null}

        {filteredRoles.length === 0 ? (
          <p className={styles.emptyRail}>No roles match your search.</p>
        ) : null}
      </nav>
    </aside>
  );
}
