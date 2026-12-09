"use client";

import React from "react";
import { Badge, Button } from "@/components/ui";
import styles from "./SuperAdminPermissionCatalogView.module.css";

export interface PermissionSelectionDockProps {
  selectedCount: number;
  destructiveCount: number;
  onReset: () => void;
  onCopy: () => void;
}

export function PermissionSelectionDock({
  selectedCount,
  destructiveCount,
  onReset,
  onCopy,
}: PermissionSelectionDockProps) {
  if (selectedCount === 0) return null;

  return (
    <div className={styles.selectionDock} role="region" aria-label="Selection summary">
      <span className={styles.dockSummary}>
        <strong className={styles.dockCount}>{selectedCount}</strong>{" "}
        <span>{selectedCount === 1 ? "permission enabled" : "permissions enabled"}</span>
      </span>
      {destructiveCount > 0 ? <Badge variant="danger">{destructiveCount} destructive</Badge> : null}
      <div className={styles.dockActions}>
        <Button variant="ghost" size="sm" onClick={onReset}>
          Reset
        </Button>
        <Button variant="primary" size="sm" onClick={onCopy}>
          Copy Keys
        </Button>
      </div>
    </div>
  );
}
