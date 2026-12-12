"use client";

import React from "react";
import { Badge, Button, EmptyState, Input, QrewIcon, Stack, Switch } from "@/components/ui";
import {
  type PermissionCatalogItemDto,
} from "@/contracts";
import {
  countGrantedPermissions,
  type OfficeCatalogCategory,
} from "./office-roles-helpers";
import styles from "./OfficeRolesPermissionsView.module.css";

interface OfficeRolePermissionsPanelProps {
  readonly searchQuery: string;
  readonly filteredCategories: readonly OfficeCatalogCategory[];
  readonly allVisiblePerms: readonly PermissionCatalogItemDto[];
  readonly allVisibleGranted: boolean;
  readonly grantedSet: ReadonlySet<string>;
  readonly isUpdating: boolean;
  readonly onSearchQueryChange: (value: string) => void;
  readonly onToggleAllVisible: () => void;
  readonly onTogglePermission: (perm: PermissionCatalogItemDto) => void;
  readonly onToggleGroup: (perms: readonly PermissionCatalogItemDto[], grantAll: boolean) => void;
}

export function OfficeRolePermissionsPanel({
  searchQuery,
  filteredCategories,
  allVisiblePerms,
  allVisibleGranted,
  grantedSet,
  isUpdating,
  onSearchQueryChange,
  onToggleAllVisible,
  onTogglePermission,
  onToggleGroup,
}: OfficeRolePermissionsPanelProps) {
  return (
    <Stack direction="vertical" gap="4">
      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <Input
            type="text"
            size="md"
            aria-label="Search office permissions"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search permissions by title, key, or description"
            leftIcon={<QrewIcon name="search" size={14} />}
          />
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={allVisiblePerms.length === 0 || isUpdating}
          onClick={onToggleAllVisible}
        >
          {allVisibleGranted ? "Disable all" : "Enable all"} ({allVisiblePerms.length})
        </Button>
      </div>

      {filteredCategories.length === 0 ? (
        <EmptyState
          size="sm"
          title="No matching permissions"
          description="Try clearing the search query."
        />
      ) : (
        filteredCategories.map(({ catName, perms, visible }) => {
          const totalGranted = countGrantedPermissions(perms, grantedSet);

          return (
            <div key={catName} className={styles.categoryCard}>
              <div className={styles.categoryHeader}>
                <h3 className={styles.categoryTitle}>{catName}</h3>
                <Badge variant="neutral">
                  {totalGranted} / {perms.length} granted
                </Badge>
              </div>

              <div className={styles.categoryBody}>
                <div className={styles.typeBandHeader}>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={isUpdating}
                    onClick={() =>
                      onToggleGroup(visible, countGrantedPermissions(visible, grantedSet) !== visible.length)
                    }
                  >
                    {countGrantedPermissions(visible, grantedSet) === visible.length ? "Revoke all" : "Grant all"}
                  </Button>
                </div>

                <div className={styles.permGrid}>
                  {visible.map((perm) => (
                    <div key={perm.key} className={styles.permCard}>
                      <div className={styles.permCardText}>
                        <span className={styles.permTitle}>{perm.description}</span>
                        <code className={styles.permKey}>{perm.key}</code>
                      </div>
                      <Switch
                        ariaLabel={perm.description}
                        disabled={isUpdating}
                        checked={grantedSet.has(perm.key)}
                        onCheckedChange={() => onTogglePermission(perm)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })
      )}
    </Stack>
  );
}
