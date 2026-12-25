"use client";

import React, { useMemo, useState } from "react";
import { EmptyState } from "./Badges";
import { Button } from "./button";
import {
  createEmptyFilterState,
  hasActiveDataTableFilters,
  processDataTableRows,
  splitHighlightSegments,
  type DataTableEngineColumn,
  type DataTableFilterState,
  type DataTableSortDirection,
  type DataTableSortState,
} from "./data-table-engine";
import { DataTableHeaderCell } from "./DataTableHeaderCell";
import { DataTableToolbar } from "./DataTableToolbar";
import { Skeleton } from "./skeleton";
import styles from "./DataTable.module.css";

export interface DataTableRenderContext {
  highlight: (text: string) => React.ReactNode;
}

export interface DataTableColumn<T> extends DataTableEngineColumn<T> {
  align?: "left" | "right";
  /** Keeps the cell on one line, for dates and short codes. */
  noWrap?: boolean;
  render: (row: T, context: DataTableRenderContext) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: readonly DataTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  isLoading?: boolean;
  skeletonRows?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyFilterTitle?: string;
  emptyFilterDescription?: string;
  onRowClick?: (row: T) => void;
  sortKey?: string;
  sortDirection?: DataTableSortDirection;
  onSort?: (key: string) => void;
  defaultSort?: DataTableSortState | null;
  enableToolbar?: boolean;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  toolbarActions?: React.ReactNode;
  onResetFilters?: () => void;
  ariaLabel?: string;
  /**
   * The rows are one page of a longer list on the server. Search, filters and sorting then cover
   * this page only, and the table says so.
   */
  pageOnly?: boolean;
}

function HighlightedText({
  text,
  queries,
}: {
  text: string;
  queries: readonly string[];
}) {
  const segments = splitHighlightSegments(text, queries);
  if (segments.length === 0) return null;
  return (
    <>
      {segments.map((seg, idx) =>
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

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  isLoading = false,
  skeletonRows = 4,
  emptyTitle = "No records found",
  emptyDescription = "Records will appear here once created.",
  emptyFilterTitle = "No matching records",
  emptyFilterDescription = "Try adjusting or resetting your search and column filters.",
  onRowClick,
  sortKey,
  sortDirection = "asc",
  onSort,
  defaultSort = null,
  enableToolbar = false,
  searchQuery: controlledSearch,
  onSearchChange,
  searchPlaceholder = "Search across all columns...",
  searchAriaLabel = "Search table",
  toolbarActions,
  onResetFilters,
  ariaLabel,
  pageOnly = false,
}: DataTableProps<T>) {
  const [filters, setFilters] = useState<DataTableFilterState>(createEmptyFilterState);
  const [internalSort, setInternalSort] = useState<DataTableSortState | null>(defaultSort);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const col of columns) init[col.key] = col.defaultVisible !== false;
    return init;
  });

  const effectiveSearch = controlledSearch ?? filters.searchQuery;
  const effectiveFilters: DataTableFilterState = useMemo(
    () => ({ ...filters, searchQuery: effectiveSearch }),
    [filters, effectiveSearch]
  );

  const isControlledSort = Boolean(onSort);
  const activeSort: DataTableSortState | null = useMemo(() => {
    if (!isControlledSort) return internalSort;
    return sortKey ? { key: sortKey, direction: sortDirection } : null;
  }, [isControlledSort, sortKey, sortDirection, internalSort]);

  const visibleColumns = useMemo(
    () => columns.filter((col) => columnVisibility[col.key] !== false),
    [columns, columnVisibility]
  );

  const hasEngineFeatures =
    enableToolbar ||
    columns.some((col) => col.filterable || col.sortable || col.hideable === true);

  const processedRows = useMemo(() => {
    if (isControlledSort) {
      return processDataTableRows(rows, columns, effectiveFilters, null, rowKey);
    }
    return processDataTableRows(rows, columns, effectiveFilters, activeSort, rowKey);
  }, [rows, columns, effectiveFilters, activeSort, isControlledSort, rowKey]);

  const hasAnyFilter = hasActiveDataTableFilters(effectiveFilters);

  const handleSortClick = (key: string) => {
    if (onSort) {
      onSort(key);
      return;
    }
    setInternalSort((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  };

  const handleSelectSort = (next: DataTableSortState | null) => {
    if (onSort && next) onSort(next.key);
    else setInternalSort(next);
  };

  const handleReset = () => {
    setFilters(createEmptyFilterState());
    onSearchChange?.("");
    onResetFilters?.();
  };

  const handleToggleColumn = (key: string) => {
    setColumnVisibility((prev) => ({
      ...prev,
      [key]: prev[key] === false,
    }));
  };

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

  return (
    <div className={styles.container}>
      {hasEngineFeatures ? (
        <DataTableToolbar
          searchQuery={effectiveSearch}
          onSearchChange={(val) => {
            if (onSearchChange) onSearchChange(val);
            else setFilters((prev) => ({ ...prev, searchQuery: val }));
          }}
          searchPlaceholder={searchPlaceholder}
          searchAriaLabel={searchAriaLabel}
          totalCount={rows.length}
          visibleCount={processedRows.length}
          hasAnyFilter={hasAnyFilter}
          onResetFilters={handleReset}
          columns={columns}
          columnVisibility={columnVisibility}
          onToggleColumn={handleToggleColumn}
          sort={activeSort}
          onSelectSort={handleSelectSort}
          toolbarActions={toolbarActions}
          pageOnly={pageOnly}
        />
      ) : null}

      <div className={styles.wrapper}>
        <table className={styles.table} aria-label={ariaLabel}>
          <thead>
            <tr>
              {visibleColumns.map((col) => (
                <DataTableHeaderCell
                  key={col.key}
                  header={col.header}
                  align={col.align}
                  sortable={Boolean(col.sortable && (onSort || !isControlledSort))}
                  filterable={Boolean(col.filterable)}
                  sortDirection={activeSort?.key === col.key ? activeSort.direction : undefined}
                  onSort={() => handleSortClick(col.key)}
                  onSelectSort={(direction) =>
                    handleSelectSort(direction ? { key: col.key, direction } : null)
                  }
                  pageOnly={pageOnly}
                  includeValue={filters.columnFilters[col.key] ?? ""}
                  excludeValue={filters.excludeFilters[col.key] ?? ""}
                  emptyOnly={Boolean(filters.emptyFilters[col.key])}
                  onChangeInclude={(val) =>
                    setFilters((prev) => ({
                      ...prev,
                      columnFilters: { ...prev.columnFilters, [col.key]: val },
                    }))
                  }
                  onChangeExclude={(val) =>
                    setFilters((prev) => ({
                      ...prev,
                      excludeFilters: { ...prev.excludeFilters, [col.key]: val },
                    }))
                  }
                  onToggleEmpty={() =>
                    setFilters((prev) => ({
                      ...prev,
                      emptyFilters: {
                        ...prev.emptyFilters,
                        [col.key]: !prev.emptyFilters[col.key],
                      },
                    }))
                  }
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: skeletonRows }, (_, rowIndex) => (
                <tr key={`skeleton-${rowIndex}`} className={styles.row} aria-hidden="true">
                  {visibleColumns.map((col) => (
                    <td key={col.key} className={styles.td}>
                      <Skeleton height="16px" width="80%" />
                    </td>
                  ))}
                </tr>
              ))
            ) : processedRows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, visibleColumns.length)} className={styles.emptyCell}>
                  <EmptyState
                    title={hasAnyFilter ? emptyFilterTitle : emptyTitle}
                    description={hasAnyFilter ? emptyFilterDescription : emptyDescription}
                    action={
                      hasAnyFilter ? (
                        <Button size="sm" variant="secondary" onClick={handleReset}>
                          Reset Filters
                        </Button>
                      ) : undefined
                    }
                  />
                </td>
              </tr>
            ) : (
              processedRows.map((row) => {
                const rowClass = [styles.row, onRowClick ? styles.rowClickable : ""]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <tr
                    key={rowKey(row)}
                    className={rowClass}
                    tabIndex={onRowClick ? 0 : undefined}
                    role={onRowClick ? "button" : undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={onRowClick ? (e) => handleRowKeyDown(e, row) : undefined}
                  >
                    {visibleColumns.map((col) => {
                      const tdClass = [
                        styles.td,
                        col.align === "right" ? styles.tdRight : "",
                        col.noWrap ? styles.tdNoWrap : "",
                      ]
                        .filter(Boolean)
                        .join(" ");
                      const queries = [effectiveSearch, filters.columnFilters[col.key] ?? ""];
                      const context: DataTableRenderContext = {
                        highlight: (text: string) => (
                          <HighlightedText text={text} queries={queries} />
                        ),
                      };
                      return (
                        <td key={col.key} className={tdClass}>
                          {col.render(row, context)}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
