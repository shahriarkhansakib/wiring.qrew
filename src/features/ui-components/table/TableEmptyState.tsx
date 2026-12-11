"use client";

import React from "react";
import { Button } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import styles from "./table-shell.module.css";

interface TableEmptyStateProps {
  currentTab: "active" | "archived";
  hasAnyFilter: boolean;
  onSwitchToActive: () => void;
  onResetFilters: () => void;
}

export function TableEmptyState({
  currentTab,
  hasAnyFilter,
  onSwitchToActive,
  onResetFilters,
}: TableEmptyStateProps) {
  if (currentTab === "archived" && !hasAnyFilter) {
    return (
      <>
        <div className={styles.emptyIcon}>
          <QrewIcon name="archive" size={28} />
        </div>
        <div className={styles.emptyTitle}>No archived records</div>
        <div className={styles.emptyDesc}>
          Records archived from the Active tab will appear here. You can unarchive them anytime.
        </div>
        <Button type="button" variant="secondary" size="sm" id="btn-switch-to-active" onClick={onSwitchToActive}>
          Go to Active Clients
        </Button>
      </>
    );
  }

  return (
    <>
      <div className={styles.emptyTitle}>No matching records found</div>
      <div className={styles.emptyDesc}>Try clearing cell filters or search queries</div>
      <Button type="button" variant="secondary" size="sm" id="btn-clear-search-empty" onClick={onResetFilters}>
        Reset All Filters
      </Button>
    </>
  );
}
