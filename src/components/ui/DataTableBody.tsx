"use client";

import React from "react";
import type { DataTableColumn, DataTableRenderContext } from "./DataTable";
import { splitHighlightSegments, type DataTableCellFilter } from "./data-table-engine";
import { DataTableCell } from "./DataTableCell";
import { Skeleton } from "./skeleton";
import styles from "./DataTable.module.css";

function HighlightedText({ text, queries }: { text: string; queries: readonly string[] }) {
  return (
    <>
      {splitHighlightSegments(text, queries).map((seg, idx) =>
        seg.match ? (
          <mark key={idx} className={styles.highlight}>
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}

interface DataTableRowsProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  searchQuery: string;
  columnFilters: Record<string, string>;
  exactFilters: Readonly<Record<string, DataTableCellFilter>>;
  onToggleFilter: (key: string, filter: DataTableCellFilter, byKeyboard: boolean) => void;
}

export function DataTableRows<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  searchQuery,
  columnFilters,
  exactFilters,
  onToggleFilter,
}: DataTableRowsProps<T>) {
  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (!onRowClick) return;
    if (e.key !== "Enter" && e.key !== " ") return;
    const target = e.target as HTMLElement | null;
    if (target && target !== e.currentTarget && target.closest("button, a, input, select, textarea")) {
      return;
    }
    e.preventDefault();
    onRowClick(row);
  };

  return rows.map((row) => (
    <tr
      key={rowKey(row)}
      className={[styles.row, onRowClick ? styles.rowClickable : ""].filter(Boolean).join(" ")}
      tabIndex={onRowClick ? 0 : undefined}
      role={onRowClick ? "button" : undefined}
      onClick={onRowClick ? () => onRowClick(row) : undefined}
      onKeyDown={onRowClick ? (e) => handleRowKeyDown(e, row) : undefined}
    >
      {columns.map((col) => {
        const queries = [searchQuery, columnFilters[col.key] ?? ""];
        const context: DataTableRenderContext = {
          highlight: (text: string) => <HighlightedText text={text} queries={queries} />,
        };
        const filter = col.cellFilter?.(row) ?? null;
        return (
          <DataTableCell
            key={col.key}
            header={col.header}
            className={[
              styles.td,
              col.align === "right" ? styles.tdRight : "",
              col.noWrap ? styles.tdNoWrap : "",
            ]
              .filter(Boolean)
              .join(" ")}
            filter={filter}
            isActive={Boolean(filter) && exactFilters[col.key]?.value === filter?.value}
            filterOnClick={!onRowClick}
            onToggleFilter={(next, byKeyboard) => onToggleFilter(col.key, next, byKeyboard)}
          >
            {col.render(row, context)}
          </DataTableCell>
        );
      })}
    </tr>
  ));
}

export function DataTableSkeletonRows({ columnKeys, count }: { columnKeys: string[]; count: number }) {
  return Array.from({ length: count }, (_, rowIndex) => (
    <tr key={`skeleton-${rowIndex}`} className={styles.row} aria-hidden="true">
      {columnKeys.map((key) => (
        <td key={key} className={styles.td}>
          <Skeleton height="16px" width="80%" />
        </td>
      ))}
    </tr>
  ));
}
