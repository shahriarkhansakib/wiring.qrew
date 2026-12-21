"use client";

import React from "react";
import { Button } from "@/components/ui";
import styles from "./OfficeModuleConfigView.module.css";

interface ModuleConfigSaveBarProps {
  readonly isDirty: boolean;
  readonly version: number;
  readonly isPending: boolean;
  readonly onReset: () => void;
}

export function ModuleConfigSaveBar({
  isDirty,
  version,
  isPending,
  onReset,
}: ModuleConfigSaveBarProps) {
  return (
    <div className={styles.saveBar}>
      <span className={styles.saveMeta}>
        {isDirty
          ? `Unsaved changes (version ${version})`
          : version === 0
            ? "Using defaults · Version 0"
            : `Up to date · Version ${version}`}
      </span>
      <div className={styles.saveActions}>
        <Button type="button" variant="ghost" size="sm" disabled={!isDirty || isPending} onClick={onReset}>
          Reset
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={!isDirty || isPending} loading={isPending}>
          Save Changes
        </Button>
      </div>
    </div>
  );
}
