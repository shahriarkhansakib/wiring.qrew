"use client";

import React, { useEffect, useRef, useState } from "react";
import { EmptyState } from "./Badges";
import { Button } from "./button";
import {
  createEmptyFilterState,
  formatDataTableCount,
  hasActiveDataTableFilters,
  listFilterChips,
  nextDataTableSort,
  processDataTableRows,
  removeFilterChip,
  toggleExactFilter,
  type DataTableCellFilter,
  type DataTableEngineColumn,
  type DataTableFilterChip,
  type DataTableFilterState,
  type DataTableSortState,
} from "./data-table-engine";
import { DataTableRows, DataTableSkeletonRows } from "./DataTableBody";
import { DataTableFilterChips } from "./DataTableFilterChips";
import { DataTableHeaderCell } from "./DataTableHeaderCell";
import { DataTableToolbar } from "./DataTableToolbar";
import type { DataTableServer } from "./use-server-table";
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
  defaultSort?: DataTableSortState | null;
  enableToolbar?: boolean;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  toolbarActions?: React.ReactNode;
  /** Also resets filters that live outside the table. */
  onResetFilters?: () => void;
  /** A filter outside the table (dates, a currency) is on, so "no match" offers "Clear all". */
  hasOtherFilters?: boolean;
  ariaLabel?: string;
  /**
   * The rows are one page of a longer list whose endpoint can't sort or filter. The tools then
   * cover this page only, and the table says so. Prefer `server`.
   */
  pageOnly?: boolean;
  /**
   * From `useServerTable`: the server sorts, searches and filters the whole list, and `rows` are
   * shown as they come. Columns offer only what the endpoint supports.
   */
  server?: DataTableServer;
  /** Every row that matches on the server, across pages. */
  totalItems?: number;
  /** Replaces the rows, and keeps the search and the active filters in place. */
  error?: React.ReactNode;
}

export function DataTable<T>({
  columns: givenColumns,
  rows,
  rowKey,
  isLoading = false,
  skeletonRows = 4,
  emptyTitle = "No records found",
  emptyDescription = "Records will appear here once created.",
  emptyFilterTitle = "No matching records",
  emptyFilterDescription = "Try adjusting or resetting your search and column filters.",
  onRowClick,
  defaultSort = null,
  enableToolbar = false,
  searchQuery: controlledSearch,
  onSearchChange,
  searchPlaceholder = "Search across all columns...",
  searchAriaLabel = "Search table",
  toolbarActions,
  onResetFilters,
  hasOtherFilters = false,
  ariaLabel,
  pageOnly = false,
  server,
  totalItems,
  error,
}: DataTableProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<string | null>(null);
  const [filters, setFilters] = useState<DataTableFilterState>(createEmptyFilterState);
  const [internalSort, setInternalSort] = useState<DataTableSortState | null>(defaultSort);
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const col of givenColumns) init[col.key] = col.defaultVisible !== false;
    return init;
  });

  const columns = server
    ? givenColumns.map((col) => ({
        ...col,
        sortable: server.canSort(col.key),
        filterable: false,
        cellFilter: server.canFilter(col.key) ? col.cellFilter : undefined,
      }))
    : givenColumns;

  const effectiveSearch = server?.search ?? controlledSearch ?? filters.searchQuery;
  const effectiveFilters: DataTableFilterState = server
    ? { ...createEmptyFilterState(), searchQuery: effectiveSearch, exactFilters: server.filters }
    : { ...filters, searchQuery: effectiveSearch };
  const exactFilters = effectiveFilters.exactFilters ?? {};
  const activeSort = server ? server.sort : internalSort;

  const visibleColumns = columns.filter((col) => columnVisibility[col.key] !== false);

  const hasEngineFeatures =
    enableToolbar ||
    columns.some((col) => col.filterable || col.sortable || col.hideable === true);

  const processedRows = server
    ? rows
    : processDataTableRows(rows, columns, effectiveFilters, activeSort, rowKey);

  const hasAnyFilter = hasOtherFilters || hasActiveDataTableFilters(effectiveFilters);

  const handleSelectSort = server ? server.onSort : setInternalSort;
  const handleSortClick = (key: string) =>
    handleSelectSort(nextDataTableSort(activeSort, key, server?.defaultSort));

  const handleReset = () => {
    if (server) server.onClear();
    else setFilters(createEmptyFilterState());
    onSearchChange?.("");
    onResetFilters?.();
  };

  const handleToggleFilter = (key: string, filter: DataTableCellFilter, byKeyboard: boolean) => {
    returnFocusRef.current = byKeyboard ? key : null;
    if (server) server.onFilter(key, filter);
    else {
      setFilters((prev) => ({
        ...prev,
        exactFilters: toggleExactFilter(prev.exactFilters ?? {}, key, filter),
      }));
    }
  };

  const handleRemoveChip = (chip: DataTableFilterChip) => {
    returnFocusRef.current = chip.key;
    if (server) server.onFilter(chip.key, null);
    else setFilters((prev) => removeFilterChip(prev, chip));
  };

  // The focused button may be gone with its row or chip. Go on at the chip it made, another chip or
  // the search, so the focus stays visible and named.
  useEffect(() => {
    const key = returnFocusRef.current;
    const container = containerRef.current;
    returnFocusRef.current = null;
    if (key === null || !container || container.contains(document.activeElement)) return;
    const removers = [...container.querySelectorAll<HTMLElement>("[data-filter-key]")];
    const target =
      removers.find((button) => button.dataset.filterKey === key) ??
      removers[0] ??
      container.querySelector<HTMLElement>("input, button");
    target?.focus({ preventScroll: true });
  });

  const isPastEnd = Boolean(server && !isLoading && !error && totalItems && rows.length === 0);
  useEffect(() => {
    if (isPastEnd) server?.onPastEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `server` is new on every render
  }, [isPastEnd]);

  const handleToggleColumn = (key: string) => {
    setColumnVisibility((prev) => ({
      ...prev,
      [key]: prev[key] === false,
    }));
  };

  return (
    <div ref={containerRef} className={styles.container}>
      {hasEngineFeatures ? (
        <DataTableToolbar
          searchQuery={effectiveSearch}
          onSearchChange={(val) => {
            if (server) server.onSearch(val);
            else if (onSearchChange) onSearchChange(val);
            else setFilters((prev) => ({ ...prev, searchQuery: val }));
          }}
          searchPlaceholder={searchPlaceholder}
          searchAriaLabel={searchAriaLabel}
          count={
            server
              ? totalItems === undefined
                ? null
                : formatDataTableCount(totalItems, totalItems, false, false)
              : formatDataTableCount(processedRows.length, rows.length, hasAnyFilter, pageOnly)
          }
          columns={columns}
          columnVisibility={columnVisibility}
          onToggleColumn={handleToggleColumn}
          sort={activeSort}
          onSelectSort={handleSelectSort}
          toolbarActions={toolbarActions}
          pageOnly={pageOnly}
        />
      ) : null}

      <DataTableFilterChips
        chips={listFilterChips(effectiveFilters, columns)}
        onRemove={handleRemoveChip}
        onClearAll={handleReset}
      />

      {error ?? (
      <div className={styles.wrapper}>
        <table className={styles.table} aria-label={ariaLabel}>
          <thead>
            <tr>
              {visibleColumns.map((col) => (
                <DataTableHeaderCell
                  key={col.key}
                  header={col.header}
                  align={col.align}
                  sortable={Boolean(col.sortable)}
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
              <DataTableSkeletonRows
                columnKeys={visibleColumns.map((col) => col.key)}
                count={skeletonRows}
              />
            ) : processedRows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, visibleColumns.length)} className={styles.emptyCell}>
                  <EmptyState
                    title={hasAnyFilter ? emptyFilterTitle : emptyTitle}
                    description={hasAnyFilter ? emptyFilterDescription : emptyDescription}
                    action={
                      hasAnyFilter ? (
                        <Button size="sm" variant="secondary" onClick={handleReset}>
                          Clear all
                        </Button>
                      ) : undefined
                    }
                  />
                </td>
              </tr>
            ) : (
              <DataTableRows
                columns={visibleColumns}
                rows={processedRows}
                rowKey={rowKey}
                onRowClick={onRowClick}
                searchQuery={effectiveSearch}
                columnFilters={effectiveFilters.columnFilters}
                exactFilters={exactFilters}
                onToggleFilter={handleToggleFilter}
              />
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  );
}
