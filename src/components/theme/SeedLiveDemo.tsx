"use client";

import React from "react";
import { Button, Input } from "@/components/ui";
import type { ResolvedMode, SemanticTokens, ThemePreset } from "@/theme";
import styles from "./ThemeBuilder.module.css";
import studioStyles from "./ThemeCustomizer.module.css";

const DEMO_ROWS = [
  {
    title: "Port Logistics API",
    meta: "View logs",
    status: "Active",
  },
  {
    title: "Quarterly Billing Sync",
    meta: "2 pending approvals",
    status: "Pending",
  },
  {
    title: "Webhook Retry Queue",
    meta: "1 failed delivery",
    status: "Error",
  },
  {
    title: "Audit Export",
    meta: "Scheduled · 02:00 UTC",
    status: "Info",
  },
] as const;

export function SeedLiveDemo({
  preset,
  mode,
  onModeChange,
  tokens,
}: {
  preset: ThemePreset;
  mode: ResolvedMode;
  onModeChange: (next: ResolvedMode) => void;
  tokens: SemanticTokens;
}) {
  return (
    <div className={styles.demoSticky}>
      <div className={studioStyles.sectionHead}>
        <span className={studioStyles.sectionTitle}>Live Preview</span>
        <div className={styles.segGroup} role="group" aria-label="Demo preview mode">
          {(["light", "dark"] as ResolvedMode[]).map((m) => (
            <Button
              key={m}
              size="sm"
              variant="ghost"
              className={`${styles.segBtn}${mode === m ? ` ${styles.segBtnActive}` : ""}`}
              onClick={() => onModeChange(m)}
            >
              {m}
            </Button>
          ))}
        </div>
      </div>

      <div
        className={styles.demoCanvas}
        style={{
          "--local-bg-canvas": tokens["--bg-canvas"],
          "--local-bg-surface": tokens["--bg-surface"],
          "--local-text-primary": tokens["--text-primary"],
          "--local-text-muted": tokens["--text-muted"],
          "--local-text-on-accent": tokens["--text-on-accent"],
          "--local-border": tokens["--border-default"],
          "--local-border-subtle": tokens["--border-subtle"],
          "--local-accent": tokens["--accent-default"],
        }}
        data-demo-mode={mode}
      >
        <div className={styles.demoHeader}>
          <div className={styles.demoBrand}>
            <span className={styles.demoDot} aria-hidden="true" />
            <span className={styles.demoTitle}>{preset.name || "Custom Theme"}</span>
          </div>
          <span className={styles.demoKpiLabel}>Overview</span>
        </div>

        <div className={styles.demoBody}>
          <div className={styles.demoKpiGrid}>
            <div className={styles.demoKpiCard}>
              <div className={styles.demoKpiLabel}>Q3 Operations</div>
              <div className={styles.demoKpiValue}>98.4%</div>
            </div>
            <div className={styles.demoKpiCard}>
              <div className={styles.demoKpiLabel}>Updated</div>
              <div className={styles.demoKpiValue}>4m ago</div>
            </div>
          </div>

          <Input
            id="tc-demo-workspace-input"
            size="sm"
            className={styles.demoInput}
            label="Workspace Name"
            defaultValue="Chittagong Port Ops"
            placeholder="Click to test focus ring..."
          />

          <div className={studioStyles.rulesList}>
            {DEMO_ROWS.map((row) => (
              <div key={row.title} className={styles.demoKpiCard}>
                <div className={styles.demoTitle}>{row.title}</div>
                <div className={styles.demoKpiLabel}>
                  {row.meta} · {row.status}
                </div>
              </div>
            ))}
          </div>

          <div className={studioStyles.rowActions}>
            <Button size="sm" variant="secondary" tabIndex={-1} className={styles.demoSecondaryBtn}>
              Export
            </Button>
            <Button size="sm" variant="primary" tabIndex={-1} className={styles.demoPrimaryBtn}>
              New Entry
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
