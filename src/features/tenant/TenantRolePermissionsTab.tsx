"use client";

import React from "react";
import { Alert, Badge, Button, EmptyState, Input, QrewIcon, Stack, Switch } from "@/components/ui";
import type { PermissionCatalogItemDto } from "@/contracts";
import { permissionLabel } from "@/lib/permission-sensitivity";
import { isSensitivePermissionKey, type PermissionCategoryGroup } from "./role-studio-utils";
import styles from "./TenantRolesView.module.css";

interface TenantRolePermissionsTabProps {
  readonly permFilter: string;
  readonly showSelectedOnly: boolean;
  readonly selectedCount: number;
  readonly selectedSet: ReadonlySet<string>;
  readonly isReadOnly: boolean;
  readonly permissionsError?: string;
  readonly permissionGroups: readonly PermissionCategoryGroup[];
  readonly collapsedGroups: ReadonlySet<string>;
  readonly onPermFilterChange: (value: string) => void;
  readonly onToggleSelectedOnly: () => void;
  readonly onClearPermissions: () => void;
  readonly onToggleGroupCollapsed: (category: string) => void;
  readonly onSetGroup: (items: readonly PermissionCatalogItemDto[], enabled: boolean) => void;
  readonly onTogglePermission: (key: string) => void;
}

export function TenantRolePermissionsTab({
  permFilter,
  showSelectedOnly,
  selectedCount,
  selectedSet,
  isReadOnly,
  permissionsError,
  permissionGroups,
  collapsedGroups,
  onPermFilterChange,
  onToggleSelectedOnly,
  onClearPermissions,
  onToggleGroupCollapsed,
  onSetGroup,
  onTogglePermission,
}: TenantRolePermissionsTabProps) {
  return (
    <Stack direction="vertical" gap="3">
      {permissionsError ? (
        <Alert
          variant="danger"
          title="Permission error"
          description={permissionsError}
        />
      ) : null}

      <div className={styles.permsToolbar}>
        <div className={styles.permsSearch}>
          <Input
            id="perm-filter"
            type="text"
            size="md"
            aria-label="Search permissions"
            value={permFilter}
            onChange={(e) => onPermFilterChange(e.target.value)}
            placeholder="Search permissions"
            leftIcon={<QrewIcon name="search" size={14} />}
          />
        </div>
        <Button
          type="button"
          size="md"
          variant={showSelectedOnly ? "primary" : "secondary"}
          aria-pressed={showSelectedOnly}
          data-testid="show-selected-permissions-btn"
          onClick={onToggleSelectedOnly}
        >
          <QrewIcon name="filter" size={14} />
          <span>Selected only ({selectedCount})</span>
        </Button>
        {!isReadOnly && selectedCount > 0 ? (
          <Button type="button" size="md" variant="secondary" onClick={onClearPermissions}>
            Clear permissions
          </Button>
        ) : null}
      </div>

      {permissionGroups.length === 0 ? (
        <EmptyState
          size="sm"
          title={showSelectedOnly ? "No selected permissions" : "No matching permissions"}
          description={
            showSelectedOnly
              ? "No selected permissions match the current filter."
              : "Try a different search term."
          }
        />
      ) : (
        permissionGroups.map(({ category, all, items }) => {
          const enabledCount = all.filter((p) => selectedSet.has(p.key)).length;
          const collapsed = collapsedGroups.has(category) && !permFilter.trim();
          const allEnabled = enabledCount === all.length;

          return (
            <div key={category} className={styles.permGroup}>
              <div className={styles.permGroupHead}>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-expanded={!collapsed}
                  onClick={() => onToggleGroupCollapsed(category)}
                  className={styles.permGroupToggle}
                >
                  <QrewIcon name={collapsed ? "chevronRight" : "chevronDown"} size={14} />
                  <span>{category}</span>
                  <span className={styles.permGroupCount}>
                    · {enabledCount}/{all.length}
                  </span>
                </Button>
                {!isReadOnly ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onSetGroup(all, !allEnabled)}
                  >
                    {allEnabled ? "Disable all" : "Enable all"}
                  </Button>
                ) : null}
              </div>

              {collapsed ? null : (
                <ul className={styles.permList}>
                  {items.map((perm) => {
                    const sensitive = isSensitivePermissionKey(perm.key);
                    return (
                      <li key={perm.key} className={styles.permRow}>
                        <div className={styles.permText}>
                          <div className={styles.permTitleRow}>
                            <span className={styles.permTitle}>{permissionLabel(perm)}</span>
                            {sensitive ? (
                              <Badge variant="warning">Sensitive</Badge>
                            ) : null}
                          </div>
                        </div>
                        <Switch
                          ariaLabel={permissionLabel(perm)}
                          disabled={isReadOnly}
                          checked={selectedSet.has(perm.key)}
                          onCheckedChange={() => onTogglePermission(perm.key)}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })
      )}
    </Stack>
  );
}
