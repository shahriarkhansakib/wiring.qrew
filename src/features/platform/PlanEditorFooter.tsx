"use client";

import React from "react";
import { Button, QrewIcon } from "@/components/ui";
import type { SubscriptionPlanDto } from "@/contracts";
import styles from "./PlanModals.module.css";

interface PlanEditorFooterProps {
  readonly isCreate: boolean;
  readonly existingPlan: SubscriptionPlanDto | null;
  readonly effectiveColor: string;
  readonly saving: boolean;
  readonly onRequestDelete?: (plan: SubscriptionPlanDto) => void;
  readonly onCancel: () => void;
  readonly onSave: () => void;
}

export function PlanEditorFooter({
  isCreate,
  existingPlan,
  effectiveColor,
  saving,
  onRequestDelete,
  onCancel,
  onSave,
}: PlanEditorFooterProps) {
  return (
    <div className="modal-footer" style={{ "--local-plan-accent": effectiveColor }}>
      <div className={styles.footer}>
        <div>
          {!isCreate && existingPlan && onRequestDelete ? (
            <Button
              type="button"
              variant="ghost"
              className={styles.deleteBtn}
              disabled={!existingPlan.isCustom}
              title={
                existingPlan.isCustom
                  ? `Remove ${existingPlan.name}`
                  : "Built-in tiers cannot be removed. Use Reset Defaults to restore baseline pricing."
              }
              onClick={() => {
                if (existingPlan.isCustom) onRequestDelete(existingPlan);
              }}
            >
              <QrewIcon name="trash" />
              <span>Remove Tier</span>
            </Button>
          ) : null}
        </div>
        <div className={styles.footerActions}>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            className={styles.saveBtn}
            onClick={onSave}
            loading={saving}
            disabled={saving}
          >
            <QrewIcon name="check" />
            <span>{saving ? "Saving…" : isCreate ? "Create Custom Tier" : "Save Changes"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
