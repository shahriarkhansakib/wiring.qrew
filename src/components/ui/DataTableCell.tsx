"use client";

import React, { useEffect, useRef } from "react";
import type { DataTableCellFilter } from "./data-table-engine";
import styles from "./DataTable.module.css";

/** Long enough for a double click to select its word before the filter would run. */
const CLICK_DELAY_MS = 220;
/** These keep their own click; the filter button beside them filters instead. */
const OWN_ACTION = "a, button, input, select, textarea, label, .qrew-ui-badge";

export function FilterIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 5h18l-7 8.5V19l-4 2v-7.5z" />
    </svg>
  );
}

interface DataTableCellProps {
  header: string;
  className: string;
  /** What this cell filters by; `null` when the column has no cell filter or the cell is empty. */
  filter: DataTableCellFilter | null;
  isActive: boolean;
  /** Off when a click on the row opens it. */
  filterOnClick: boolean;
  onToggleFilter: (filter: DataTableCellFilter, byKeyboard: boolean) => void;
  children: React.ReactNode;
}

export function DataTableCell({
  header,
  className,
  filter,
  isActive,
  filterOnClick,
  onToggleFilter,
  children,
}: DataTableCellProps) {
  const cellRef = useRef<HTMLTableCellElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  if (!filter) return <td className={className}>{children}</td>;

  const handleCellClick = (e: React.MouseEvent<HTMLTableCellElement>) => {
    if ((e.target as Element).closest(OWN_ACTION)) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const selection = window.getSelection();
      const isSelecting =
        selection && !selection.isCollapsed && cellRef.current?.contains(selection.anchorNode);
      if (!isSelecting) onToggleFilter(filter, false);
    }, CLICK_DELAY_MS);
  };

  const action = isActive
    ? `Stop filtering ${header} by ${filter.label}`
    : `Filter ${header} by ${filter.label}`;
  return (
    <td
      ref={cellRef}
      className={[className, styles.tdFilter, filterOnClick ? styles.tdFilterClick : ""]
        .filter(Boolean)
        .join(" ")}
      onClick={filterOnClick ? handleCellClick : undefined}
    >
      {children}
      <button
        type="button"
        className={[styles.cellFilterBtn, isActive ? styles.cellFilterBtnActive : ""]
          .filter(Boolean)
          .join(" ")}
        aria-label={action}
        aria-pressed={isActive}
        title={action}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFilter(filter, e.detail === 0);
        }}
      >
        <FilterIcon filled={isActive} />
      </button>
    </td>
  );
}
