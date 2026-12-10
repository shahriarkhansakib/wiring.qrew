"use client";

import React from "react";
import { Button, Input, QrewIcon, Switch } from "@/components/ui";
import type { PlanEntitlementDto } from "@/contracts";
import styles from "./PlanModals.module.css";

interface PlanEditorEntitlementsSectionProps {
  readonly entitlements: readonly PlanEntitlementDto[];
  readonly isCustomTier: boolean;
  readonly newFeatureName: string;
  readonly error?: string;
  readonly errorId: string;
  readonly onNewFeatureNameChange: (value: string) => void;
  readonly onAddFeature: () => void;
  readonly onEnableAll: () => void;
  readonly onClearAll: () => void;
  readonly onToggleEntitlement: (idx: number, checked: boolean) => void;
  readonly onRemoveEntitlement: (idx: number) => void;
}

export function PlanEditorEntitlementsSection({
  entitlements,
  isCustomTier,
  newFeatureName,
  error,
  errorId,
  onNewFeatureNameChange,
  onAddFeature,
  onEnableAll,
  onClearAll,
  onToggleEntitlement,
  onRemoveEntitlement,
}: PlanEditorEntitlementsSectionProps) {
  const includedCount = entitlements.filter((e) => e.included).length;

  return (
    <div className={styles.entitlements}>
      <div className={styles.entitlementsHead}>
        <div className={styles.entitlementsTitleWrap}>
          <span className={styles.entitlementsTitle}>Feature Entitlements</span>
          <span className={styles.entitlementsCount}>
            {includedCount}/{entitlements.length}
          </span>
          <Button type="button" size="sm" variant="ghost" onClick={onEnableAll}>
            Enable All
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onClearAll}>
            Clear All
          </Button>
        </div>

        <div className={styles.addWrap}>
          <Input
            type="text"
            size="sm"
            value={newFeatureName}
            onChange={(e) => onNewFeatureNameChange(e.target.value)}
            aria-label="New feature name"
            aria-describedby={error ? errorId : undefined}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onAddFeature();
              }
            }}
            placeholder="Add custom capability…"
          />
          <Button type="button" size="sm" variant="secondary" onClick={onAddFeature}>
            <QrewIcon name="plus" />
            <span>Add</span>
          </Button>
        </div>
      </div>

      <div className={styles.entitlementsGrid}>
        {entitlements.map((ent, idx) => (
          <div
            key={`${ent.name}-${idx}`}
            className={`${styles.featureRow}${ent.included ? ` ${styles.featureRowOn}` : ""}`}
          >
            <div className={styles.featureLabel} title={ent.name}>
              <span className={styles.featureName}>{ent.name}</span>
              <Switch
                ariaLabel={ent.name}
                checked={ent.included}
                onCheckedChange={(checked) => onToggleEntitlement(idx, checked)}
              />
            </div>
            {isCustomTier ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                iconOnly
                aria-label={`Remove ${ent.name}`}
                title="Remove feature line"
                onClick={() => onRemoveEntitlement(idx)}
              >
                <QrewIcon name="close" />
              </Button>
            ) : null}
          </div>
        ))}
      </div>

      {error ? (
        <span id={errorId} className={styles.fieldError} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
