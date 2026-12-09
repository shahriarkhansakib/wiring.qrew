"use client";

import React, { useId } from "react";
import { Badge, Button, Switch } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { PermissionAccessType, PermissionCatalogItemDto } from "@/contracts";
import {
  ACCESS_GROUP_META,
  countSelectedInPermissions,
  type FilteredCatalogCategory,
} from "./permission-catalog-helpers";
import styles from "./SuperAdminPermissionCatalogView.module.css";

const TYPE_GROUP_CLASS: Record<PermissionAccessType, string> = {
  read: styles.typeGroupRead,
  write: styles.typeGroupWrite,
  danger: styles.typeGroupDanger,
};

const CHIP_ACTIVE_CLASS: Record<PermissionAccessType, string> = {
  read: styles.chipActiveRead,
  write: styles.chipActiveWrite,
  danger: styles.chipActiveDanger,
};

function PermissionCard({
  perm,
  checked,
  onToggle,
}: {
  perm: PermissionCatalogItemDto;
  checked: boolean;
  onToggle: (key: string) => void;
}) {
  const switchId = useId();

  return (
    <div className={`${styles.permCard}${checked ? ` ${styles.permCardOn}` : ""}`}>
      <div className={styles.permTop}>
        <div className={styles.permInfo}>
          <div className={styles.rowHead}>
            <label htmlFor={switchId} className={styles.permTitle}>
              {perm.title}
            </label>
            {perm.sensitive ? (
              <Badge variant="warning">
                <QrewIcon name="lock" size={11} />
                <span>Sensitive</span>
              </Badge>
            ) : null}
          </div>
          <p className={styles.rowDesc}>{perm.description}</p>
        </div>

        <Switch
          id={switchId}
          checked={checked}
          onCheckedChange={() => onToggle(perm.key)}
          ariaLabel={perm.title}
        />
      </div>

      <div className={styles.permMeta}>
        <code className={styles.permKey}>{perm.key}</code>
        {perm.planFeature ? <Badge variant="info">{perm.planFeature}</Badge> : null}
      </div>
    </div>
  );
}

export interface PermissionCatalogCategorySectionProps {
  scopeId: string;
  category: FilteredCatalogCategory;
  selectedKeys: ReadonlySet<string>;
  onTogglePermission: (key: string) => void;
  onToggleBulk: (perms: readonly PermissionCatalogItemDto[], select: boolean, label: string) => void;
}

export function PermissionCatalogCategorySection({
  scopeId,
  category,
  selectedKeys,
  onTogglePermission,
  onToggleBulk,
}: PermissionCatalogCategorySectionProps) {
  const selectedInCat = countSelectedInPermissions(category.allPerms, selectedKeys);
  const visibleSelectedInCat = countSelectedInPermissions(category.visiblePerms, selectedKeys);
  const allVisibleCatSelected =
    category.visiblePerms.length > 0 && visibleSelectedInCat === category.visiblePerms.length;
  const partialVisibleCatSelected =
    visibleSelectedInCat > 0 && visibleSelectedInCat < category.visiblePerms.length;

  return (
    <section
      key={`${scopeId}-${category.slug}`}
      className={styles.categoryCard}
      id={`dpc-cat-${category.slug}`}
      aria-labelledby={`dpc-h-${category.slug}`}
    >
      <div className={styles.categoryHead}>
        <div className={styles.categoryTitleWrap}>
          <Switch
            checked={allVisibleCatSelected}
            onCheckedChange={(checked) =>
              onToggleBulk(category.visiblePerms, checked, category.name)
            }
            ariaLabel={`Toggle all permissions in ${category.name}`}
          />
          <h2 id={`dpc-h-${category.slug}`} className={styles.categoryTitle}>
            {category.name}
          </h2>
          <Badge variant={selectedInCat > 0 ? "success" : "neutral"}>
            {selectedInCat} / {category.allPerms.length} enabled
          </Badge>
          {partialVisibleCatSelected ? <Badge variant="accent">Partial</Badge> : null}
        </div>
      </div>

      <div className={styles.groupList}>
        {ACCESS_GROUP_META.map((groupMeta) => {
          const groupPerms = category.visiblePerms.filter((p) => p.type === groupMeta.id);
          if (groupPerms.length === 0) return null;

          const selectedInGroup = countSelectedInPermissions(groupPerms, selectedKeys);
          const allTypeOn = selectedInGroup === groupPerms.length;
          const partialTypeOn = selectedInGroup > 0 && selectedInGroup < groupPerms.length;

          const btnLabel = allTypeOn
            ? `${groupMeta.label} (${groupPerms.length}/${groupPerms.length})`
            : partialTypeOn
              ? `${groupMeta.label} (${selectedInGroup}/${groupPerms.length})`
              : `Select ${groupMeta.label} (${groupPerms.length})`;

          return (
            <div
              key={groupMeta.id}
              className={`${styles.typeGroup} ${TYPE_GROUP_CLASS[groupMeta.id]}`}
              role="group"
              aria-label={`${category.name} — ${groupMeta.label}`}
            >
              <div className={styles.groupLabel}>
                <span className={styles.groupName}>{groupMeta.label}</span>
                <span className={styles.groupCount}>{groupPerms.length}</span>
                <Button
                  variant={allTypeOn ? "secondary" : "outline"}
                  size="sm"
                  className={`${styles.chipBtn}${allTypeOn ? ` ${CHIP_ACTIVE_CLASS[groupMeta.id]}` : ""}${partialTypeOn ? ` ${styles.chipPartial}` : ""}`}
                  title={`Toggle all ${groupMeta.label}-tagged permissions in ${category.name}`}
                  aria-pressed={allTypeOn}
                  onClick={() =>
                    onToggleBulk(
                      groupPerms,
                      !allTypeOn,
                      `${groupMeta.label} permissions in ${category.name}`
                    )
                  }
                >
                  {btnLabel}
                </Button>
              </div>

              {groupPerms.map((perm) => (
                <PermissionCard
                  key={perm.key}
                  perm={perm}
                  checked={selectedKeys.has(perm.key)}
                  onToggle={onTogglePermission}
                />
              ))}
            </div>
          );
        })}
      </div>
    </section>
  );
}
