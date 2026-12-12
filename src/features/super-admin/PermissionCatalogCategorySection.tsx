"use client";

import React, { useId } from "react";
import { Badge, Switch } from "@/components/ui";
import type { PermissionCatalogItemDto } from "@/contracts";
import {
  countSelectedInPermissions,
  type FilteredCatalogCategory,
} from "./permission-catalog-helpers";
import styles from "./SuperAdminPermissionCatalogView.module.css";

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
          <label htmlFor={switchId} className={styles.permTitle}>
            {perm.description}
          </label>
        </div>

        <Switch
          id={switchId}
          checked={checked}
          onCheckedChange={() => onToggle(perm.key)}
          ariaLabel={perm.description}
        />
      </div>

      <div className={styles.permMeta}>
        <code className={styles.permKey}>{perm.key}</code>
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
        {category.visiblePerms.map((perm) => (
          <PermissionCard
            key={perm.key}
            perm={perm}
            checked={selectedKeys.has(perm.key)}
            onToggle={onTogglePermission}
          />
        ))}
      </div>
    </section>
  );
}
