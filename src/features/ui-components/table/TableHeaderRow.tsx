"use client";

import React from "react";
import { Button, Input } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import { SEARCH_MENU_COLS, type AllColKey, type ColKey, type SortConfig } from "./types";
import styles from "./table-grid.module.css";

interface TableHeaderRowProps {
  nested?: boolean;
  orderedColumns: Array<{ id: AllColKey; label: string }>;
  isColumnShown: (colId: AllColKey) => boolean;
  colWidths: Record<AllColKey, number>;
  effectiveActionsWidth: number;
  isActionsExpanded: boolean;
  resizingCol: AllColKey | null;
  columnFilters: Record<ColKey, string>;
  emptyFilters: Record<ColKey, boolean>;
  openHeaderSearch: Record<ColKey, boolean>;
  sortConfig: SortConfig | null;
  colFilterMenuOpen: boolean;
  colFilterMenuCol: ColKey | null;
  onOpenSortMenu: (anchorEl: HTMLElement, focusCol: ColKey, anchorKey: string) => void;
  onOpenColFilterMenu: (col: ColKey, anchorEl: HTMLElement) => void;
  onCloseColFilterMenu: () => void;
  onSetOpenHeaderSearch: (col: ColKey, open: boolean) => void;
  onColumnFilterChange: (col: ColKey, value: string) => void;
  onToggleEmptyFilter: (col: ColKey) => void;
  onResizerMouseDown: (e: React.MouseEvent, col: AllColKey) => void;
  onResizerDoubleClick: (e: React.MouseEvent, col: AllColKey) => void;
}

export function TableHeaderRow({
  nested = false,
  orderedColumns,
  isColumnShown,
  colWidths,
  effectiveActionsWidth,
  isActionsExpanded,
  resizingCol,
  columnFilters,
  emptyFilters,
  openHeaderSearch,
  sortConfig,
  colFilterMenuOpen,
  colFilterMenuCol,
  onOpenSortMenu,
  onOpenColFilterMenu,
  onCloseColFilterMenu,
  onSetOpenHeaderSearch,
  onColumnFilterChange,
  onToggleEmptyFilter,
  onResizerMouseDown,
  onResizerDoubleClick,
}: TableHeaderRowProps) {
  return (
    <tr>
      {orderedColumns.map((col) => {
        if (!isColumnShown(col.id)) return null;

        if (col.id === "actions") {
          return (
            <th
              key="actions"
              className={
                !nested
                  ? `${styles.resizableTh}${isActionsExpanded ? ` ${styles.actionsExpanded}` : ""}`
                  : undefined
              }
              data-col="actions"
              style={{ "--local-col-width": !nested ? `${effectiveActionsWidth}px` : undefined }}
            >
              <div className={styles.thHeaderInner}>
                <span className={styles.thTitleText}>Action</span>
              </div>
              {!nested ? (
                <div
                  className={`${styles.colResizer}${resizingCol === "actions" ? ` ${styles.colResizerActive}` : ""}`}
                  title="Drag to resize column (double-click to reset)"
                  onMouseDown={(e) => onResizerMouseDown(e, "actions")}
                  onDoubleClick={(e) => onResizerDoubleClick(e, "actions")}
                />
              ) : null}
            </th>
          );
        }

        const colKey = col.id;
        const label = col.label;
        const isSearchActive = Boolean(columnFilters[colKey]);
        const isEmptyActive = Boolean(emptyFilters[colKey]);
        const isSortActive = Boolean(sortConfig && sortConfig.col === colKey);
        const isOpenSearch = openHeaderSearch[colKey] || isSearchActive;
        const width = colWidths[colKey];
        const isNarrowCol = !nested && width < 175;
        const thClasses = [
          styles.resizableTh,
          isNarrowCol ? styles.narrowCol : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <th
            key={colKey}
            className={thClasses}
            data-col={colKey}
            style={{ "--local-col-width": !nested ? `${width}px` : undefined }}
          >
            <div className={styles.thHeaderInner}>
              <span
                role="button"
                tabIndex={0}
                className={`${styles.thTitleText} ${styles.thTitleClickable}`}
                data-th-sort-trigger="true"
                title={`Click to sort by ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSortMenu(e.currentTarget, colKey, `${nested ? "nested-" : ""}th-title-${colKey}`);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenSortMenu(e.currentTarget, colKey, `${nested ? "nested-" : ""}th-title-${colKey}`);
                  }
                }}
              >
                {label}
              </span>

              <div className={`${styles.thToolsGroup}${isOpenSearch ? ` ${styles.thToolsGroupOpen}` : ""}`}>
                <div
                  className={`${styles.thSearchContainer}${isOpenSearch ? ` ${styles.thSearchContainerOpen}` : ""}`}
                  data-col={colKey}
                  data-th-search-container={colKey}
                >
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    iconOnly
                    className={`${styles.thToolBtn}${isSearchActive ? ` ${styles.thToolBtnActive}` : ""}`}
                    data-col={colKey}
                    aria-label={`Search ${label}`}
                    title={`Search ${label}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isOpenSearch && !columnFilters[colKey].trim()) {
                        onSetOpenHeaderSearch(colKey, false);
                        if (colFilterMenuOpen && colFilterMenuCol === colKey) {
                          onCloseColFilterMenu();
                        }
                      } else {
                        const thEl = e.currentTarget.closest("th");
                        onSetOpenHeaderSearch(colKey, true);
                        if (SEARCH_MENU_COLS.has(colKey)) {
                          onOpenColFilterMenu(colKey, e.currentTarget);
                        }
                        setTimeout(() => thEl?.querySelector<HTMLInputElement>("[data-th-search-input]")?.focus(), 50);
                      }
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8" />
                      <path d="m21 21-4.3-4.3" />
                    </svg>
                  </Button>
                  <div className={styles.thSearchInputWrap}>
                    <Input
                      type="text"
                      size="sm"
                      containerClassName={styles.thSearchField}
                      className={styles.thSearchInput}
                      placeholder="Search..."
                      aria-label={`Filter ${label}`}
                      data-col={colKey}
                      data-th-search-input="true"
                      value={columnFilters[colKey]}
                      autoComplete="off"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (SEARCH_MENU_COLS.has(colKey)) {
                          onOpenColFilterMenu(colKey, e.currentTarget);
                        }
                      }}
                      onFocus={(e) => {
                        if (SEARCH_MENU_COLS.has(colKey)) {
                          onOpenColFilterMenu(colKey, e.currentTarget);
                        }
                      }}
                      onChange={(e) => {
                        onColumnFilterChange(colKey, e.target.value);
                        if (SEARCH_MENU_COLS.has(colKey)) {
                          onOpenColFilterMenu(colKey, e.currentTarget);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          if (!columnFilters[colKey].trim()) {
                            onSetOpenHeaderSearch(colKey, false);
                          } else {
                            onColumnFilterChange(colKey, "");
                            onSetOpenHeaderSearch(colKey, false);
                          }
                          onCloseColFilterMenu();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      iconOnly
                      className={styles.thSearchClearBtn}
                      data-col={colKey}
                      aria-label={`Clear ${label} filter`}
                      title="Clear"
                      onClick={(e) => {
                        e.stopPropagation();
                        onColumnFilterChange(colKey, "");
                        onSetOpenHeaderSearch(colKey, false);
                        if (colFilterMenuOpen && colFilterMenuCol === colKey) {
                          onCloseColFilterMenu();
                        }
                      }}
                    >
                      <QrewIcon name="close" size={11} />
                    </Button>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconOnly
                  className={`${styles.thToolBtn} ${styles.thEmptyBtn}${isEmptyActive ? ` ${styles.thToolBtnActive}` : ""}`}
                  data-col={colKey}
                  aria-label={`Filter empty records in ${label}`}
                  title={`Filter empty records in ${label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleEmptyFilter(colKey);
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                  </svg>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  iconOnly
                  className={`${styles.thToolBtn} ${styles.thSortBtn}${isSortActive ? ` ${styles.thToolBtnActive}` : ""}`}
                  data-col={colKey}
                  data-th-sort-trigger="true"
                  aria-label={`Sort by ${label}`}
                  title={isSortActive && sortConfig ? `Sorted by ${colKey} (${sortConfig.dir.toUpperCase()})` : `Sort by ${colKey}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSortMenu(e.currentTarget, colKey, `${nested ? "nested-" : ""}th-sort-${colKey}`);
                  }}
                >
                  {isSortActive && sortConfig ? (
                    sortConfig.dir === "asc" ? (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m6 9 6-6 6 6" />
                        <path d="M12 3v18" />
                      </svg>
                    ) : (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="m6 15 6 6 6-6" />
                        <path d="M12 3v18" />
                      </svg>
                    )
                  ) : (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m3 16 4 4 4-4" />
                      <path d="M7 20V4" />
                      <path d="m21 8-4-4-4 4" />
                      <path d="M17 4v16" />
                    </svg>
                  )}
                </Button>
              </div>
            </div>
            {!nested ? (
              <div
                className={`${styles.colResizer}${resizingCol === colKey ? ` ${styles.colResizerActive}` : ""}`}
                title="Drag to resize column (double-click to reset)"
                onMouseDown={(e) => onResizerMouseDown(e, colKey)}
                onDoubleClick={(e) => onResizerDoubleClick(e, colKey)}
              />
            ) : null}
          </th>
        );
      })}
    </tr>
  );
}
