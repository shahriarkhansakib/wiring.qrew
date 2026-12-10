"use client";

import React from "react";
import { Badge, Button, EmptyState, Input, QrewIcon, Stack, Switch } from "@/components/ui";
import {
  isCatalogPermissionGranted,
  type PermissionAccessType,
  type PermissionCatalogItemDto,
} from "@/contracts";
import {
  ACCESS_TYPES,
  countGrantedPermissions,
  TYPE_LABELS,
  type OfficeCatalogCategory,
} from "./office-roles-helpers";
import styles from "./OfficeRolesPermissionsView.module.css";

interface OfficeRolePermissionsPanelProps {
  readonly searchQuery: string;
  readonly activeTypes: ReadonlySet<PermissionAccessType>;
  readonly filteredCategories: readonly OfficeCatalogCategory[];
  readonly allVisiblePerms: readonly PermissionCatalogItemDto[];
  readonly allVisibleGranted: boolean;
  readonly grantedSet: ReadonlySet<string>;
  readonly isUpdating: boolean;
  readonly onSearchQueryChange: (value: string) => void;
  readonly onToggleAccessType: (type: PermissionAccessType) => void;
  readonly onToggleAllVisible: () => void;
  readonly onTogglePermission: (perm: PermissionCatalogItemDto) => void;
  readonly onToggleGroup: (perms: readonly PermissionCatalogItemDto[], grantAll: boolean) => void;
}

const BAND_CLASS: Record<PermissionAccessType, string> = {
  read: styles.typeBandRead,
  write: styles.typeBandWrite,
  danger: styles.typeBandDanger,
};

const TYPE_BADGE_VARIANT: Record<PermissionAccessType, "info" | "success" | "danger"> = {
  read: "info",
  write: "success",
  danger: "danger",
};

export function OfficeRolePermissionsPanel({
  searchQuery,
  activeTypes,
  filteredCategories,
  allVisiblePerms,
  allVisibleGranted,
  grantedSet,
  isUpdating,
  onSearchQueryChange,
  onToggleAccessType,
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

        <div className={styles.filterGroup}>
          {ACCESS_TYPES.map((typeMeta) => {
            const active = activeTypes.has(typeMeta.id);
            return (
              <Button
                key={typeMeta.id}
                type="button"
                size="sm"
                variant={active ? "primary" : "secondary"}
                aria-pressed={active}
                onClick={() => onToggleAccessType(typeMeta.id)}
              >
                {typeMeta.label}
              </Button>
            );
          })}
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
          description="Try clearing the search query or access-type filters."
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
                {ACCESS_TYPES.map((typeMeta) => {
                  const typeItems = visible.filter((p) => p.type === typeMeta.id);
                  if (typeItems.length === 0) return null;
                  const typeGranted = countGrantedPermissions(typeItems, grantedSet);
                  const allTypeGranted = typeGranted === typeItems.length;

                  return (
                    <div
                      key={typeMeta.id}
                      className={`${styles.typeBand} ${BAND_CLASS[typeMeta.id]}`}
                    >
                      <div className={styles.typeBandHeader}>
                        <Badge variant={TYPE_BADGE_VARIANT[typeMeta.id]}>
                          {TYPE_LABELS[typeMeta.id]} ({typeGranted}/{typeItems.length})
                        </Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isUpdating}
                          onClick={() => onToggleGroup(typeItems, !allTypeGranted)}
                        >
                          {allTypeGranted ? "Revoke all" : "Grant all"}
                        </Button>
                      </div>

                      <div className={styles.permGrid}>
                        {typeItems.map((perm) => {
                          const granted = isCatalogPermissionGranted(perm, grantedSet);
                          return (
                            <div key={perm.key} className={styles.permCard}>
                              <div className={styles.permCardText}>
                                <div className={styles.permTitleRow}>
                                  <span className={styles.permTitle}>{perm.title}</span>
                                  {perm.sensitive ? <Badge variant="warning">Sensitive</Badge> : null}
                                </div>
                                <code className={styles.permKey}>{perm.key}</code>
                                <span className={styles.permDesc}>{perm.description}</span>
                              </div>
                              <Switch
                                ariaLabel={perm.title}
                                disabled={isUpdating}
                                checked={granted}
                                onCheckedChange={() => onTogglePermission(perm)}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </Stack>
  );
}
