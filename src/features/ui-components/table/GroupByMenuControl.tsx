"use client";

import React from "react";
import { Button } from "@/components/ui";
import { GROUP_BY_OPTIONS, type DateDepth, type GroupByKey } from "./types";
import styles from "./GroupByMenuControl.module.css";

interface GroupByMenuControlProps {
  wrapRef: React.RefObject<HTMLDivElement | null>;
  menuOpen: boolean;
  onToggleMenu: () => void;
  groupBy: GroupByKey;
  activeGroupByLabel: string;
  dateMaxDepth: DateDepth;
  amountSplitCount: number;
  onSelectGroupBy: (next: GroupByKey) => void;
  onOpenDateDepth: () => void;
  onOpenAmountSplits: () => void;
}

/** Toolbar Group By dropdown trigger and popup menu with Date depth & Amount split actions. */
export function GroupByMenuControl({
  wrapRef,
  menuOpen,
  onToggleMenu,
  groupBy,
  activeGroupByLabel,
  dateMaxDepth,
  amountSplitCount,
  onSelectGroupBy,
  onOpenDateDepth,
  onOpenAmountSplits,
}: GroupByMenuControlProps) {
  return (
    <div className={styles.groupbyControls}>
      <div className={styles.groupbyDropdownWrap} ref={wrapRef}>
        <span className={styles.groupByLabel}>Group by:</span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={`${styles.groupbyToggleBtn}${menuOpen ? ` ${styles.groupbyToggleBtnActive}` : ""}`}
          id="btn-groupby-toggle"
          aria-expanded={menuOpen}
          title="Group records"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
        >
          <span id="current-groupby-label">{activeGroupByLabel}</span>
          <svg className={styles.chevronIcon} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </Button>

        <div className={`${styles.groupbyMenu}${menuOpen ? ` ${styles.groupbyMenuOpen}` : ""}`} id="ui-groupby-menu">
          {GROUP_BY_OPTIONS.map((opt) => {
            const isSelected = groupBy === opt.id;
            const isAmountOpt = opt.id === "amount";
            const isDateOpt = opt.id === "date";
            return (
              <div key={opt.id} className={`${styles.groupbyRow}${isSelected ? ` ${styles.groupbyRowActive}` : ""}`}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={styles.groupbyOptionBtn}
                  data-groupby={opt.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectGroupBy(opt.id);
                  }}
                >
                  <span>{opt.label}</span>
                  {isAmountOpt && amountSplitCount > 0 ? (
                    <span className={styles.groupbySplitBadge}>{amountSplitCount + 1}</span>
                  ) : null}
                  {isDateOpt && dateMaxDepth !== "date" ? (
                    <span className={styles.groupbySplitBadge}>
                      {dateMaxDepth === "year" ? "Year" : "Month"}
                    </span>
                  ) : null}
                </Button>
                <span className={styles.groupbyRowRight}>
                  {isDateOpt ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={styles.groupbyEditBtn}
                      id="btn-edit-date-depth"
                      title="Edit date grouping depth"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDateDepth();
                      }}
                    >
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        <path d="m15 5 4 4" />
                      </svg>
                      <span>Edit</span>
                    </Button>
                  ) : null}
                  {isAmountOpt ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className={styles.groupbyEditBtn}
                      id="btn-edit-amount-splits"
                      title="Edit amount split points"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenAmountSplits();
                      }}
                    >
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                        <path d="m15 5 4 4" />
                      </svg>
                      <span>Edit</span>
                    </Button>
                  ) : null}
                  <span className={styles.groupbyItemCheck}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
