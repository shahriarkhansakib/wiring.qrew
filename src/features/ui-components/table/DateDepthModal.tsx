"use client";

import React, { useMemo, useState } from "react";
import { Button, Modal } from "@/components/ui";
import type { ExpenseRecord } from "@/lib/types";
import { parseExpenseDateParts } from "./grouping";
import { DATE_DEPTH_OPTIONS, type DateDepth } from "./types";
import styles from "./TableModals.module.css";

interface DateDepthModalProps {
  open: boolean;
  rows: ExpenseRecord[];
  initialDepth: DateDepth;
  onClose: () => void;
  onApply: (nextDepth: DateDepth) => void;
}

/** Modal dialog allowing users to choose how deep Date grouping descends (Year, Month, or Date). */
export function DateDepthModal({
  open,
  rows,
  initialDepth,
  onClose,
  onApply,
}: DateDepthModalProps) {
  const [draftDepth, setDraftDepth] = useState<DateDepth>(initialDepth);

  const selectedOpt = DATE_DEPTH_OPTIONS.find((d) => d.id === draftDepth) || DATE_DEPTH_OPTIONS[2];
  const railWidthPct = draftDepth === "year" ? 0 : draftDepth === "month" ? 50 : 100;

  const stats = useMemo(() => {
    const years = new Set<string>();
    const months = new Set<string>();
    const dates = new Set<string>();
    rows.forEach((r) => {
      const p = parseExpenseDateParts(r.date);
      years.add(p.year);
      months.add(`${p.year}::${p.monthIndex}`);
      dates.add(`${p.year}::${p.monthIndex}::${p.dayNum}::${p.dateLabel}`);
    });
    return { years: years.size, months: months.size, dates: dates.size };
  }, [rows]);

  const structureSummary =
    draftDepth === "year"
      ? `${stats.years} ${stats.years === 1 ? "year" : "years"} (records open under each Year)`
      : draftDepth === "month"
        ? `${stats.years} ${stats.years === 1 ? "year" : "years"} · ${stats.months} ${stats.months === 1 ? "month" : "months"} (records open under each Month)`
        : `${stats.years} ${stats.years === 1 ? "year" : "years"} · ${stats.months} ${stats.months === 1 ? "month" : "months"} · ${stats.dates} ${stats.dates === 1 ? "date" : "dates"}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Date Grouping Depth"
      size="md"
      bareBody
      footer={
        <div className={styles.modalFooter}>
          <Button
            type="button"
            variant="secondary"
            id="btn-reset-date-depth"
            disabled={draftDepth === "date"}
            onClick={() => setDraftDepth("date")}
          >
            Reset (Date)
          </Button>
          <div className={styles.modalFooterActions}>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              id="btn-apply-date-depth"
              onClick={() => onApply(draftDepth)}
            >
              Apply Depth
            </Button>
          </div>
        </div>
      }
    >
      <div id="date-depth-modal" className={styles.splitScroll}>
        <p className={styles.splitSubtitle}>
          Choose the deepest date level for Tree &amp; Folder views. Expanding the selected level opens its records directly.
        </p>

        <div className={styles.splitSummaryGrid}>
          <div className={styles.splitStatCard}>
            <span className={styles.splitStatLabel}>Deepest Level</span>
            <span className={styles.splitStatVal} id="date-depth-summary-level">
              {selectedOpt.label}
            </span>
          </div>
          <div className={styles.splitStatCard}>
            <span className={styles.splitStatLabel}>Tree Levels</span>
            <span className={styles.splitStatVal} id="date-depth-summary-count">
              {selectedOpt.levelNum} {selectedOpt.levelNum === 1 ? "Level" : "Levels"}
            </span>
          </div>
          <div className={`${styles.splitStatCard} ${styles.splitStatCardAccent}`}>
            <span className={styles.splitStatLabel}>Records Open At</span>
            <span className={styles.splitStatVal}>{selectedOpt.label}</span>
          </div>
        </div>

        <div className={styles.depthStepperCard}>
          <div className={styles.depthTrackWrap}>
            <div className={styles.depthRail} aria-hidden="true">
              <div
                className={styles.depthRailFill}
                style={{ "--local-width": `${railWidthPct}%` }}
              />
            </div>
            {DATE_DEPTH_OPTIONS.map((opt) => {
              const isSelected = draftDepth === opt.id;
              const isReached = opt.levelNum <= selectedOpt.levelNum;
              return (
                <Button
                  key={opt.id}
                  type="button"
                  variant="ghost"
                  id={`btn-depth-${opt.id}`}
                  data-depth={opt.id}
                  className={`${styles.depthStepBtn}${isReached ? ` ${styles.depthStepBtnReached}` : ""}${isSelected ? ` ${styles.depthStepBtnSelected}` : ""}`}
                  onClick={() => setDraftDepth(opt.id)}
                >
                  <span className={styles.depthStepLevel}>Level {opt.levelNum}</span>
                  <span className={styles.depthStepName}>{opt.label}</span>
                  <span className={styles.depthStepDesc}>{opt.desc}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div>
          <div className={styles.splitPreviewHead}>Resulting Structure</div>
          <div className={styles.splitPreviewCard} id="date-depth-preview-card">
            <div className={styles.splitPreviewTop}>
              <span className={`${styles.splitPreviewSwatch} ${styles.splitColor0}`} />
              <span>{selectedOpt.pathText}</span>
            </div>
            <div className={styles.splitPreviewMeta}>
              <span>{structureSummary}</span>
              <strong>{rows.length} records</strong>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
