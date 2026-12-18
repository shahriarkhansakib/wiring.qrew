"use client";

import React from "react";
import { Alert } from "@/components/ui";
import { isViewUnderConstruction } from "@/lib/build-coverage";
import type { WorkspaceId } from "@/lib/types";
import styles from "./AppShell.module.css";

export const UNDER_CONSTRUCTION_BANNER_TITLE = "Under construction.";
export const UNDER_CONSTRUCTION_BANNER_DESCRIPTION =
  "This screen shows sample data stored in this browser only; nothing is saved to the server.";

export function UnderConstructionBanner({
  workspace,
  view,
  isProfile = false,
}: {
  workspace: WorkspaceId;
  view: string;
  isProfile?: boolean;
}) {
  if (!isViewUnderConstruction(workspace, view, isProfile)) {
    return null;
  }

  return (
    <div className={styles.underConstructionBanner} data-testid="under-construction-banner">
      <Alert
        variant="warning"
        title={UNDER_CONSTRUCTION_BANNER_TITLE}
        description={UNDER_CONSTRUCTION_BANNER_DESCRIPTION}
      />
    </div>
  );
}
