"use client";

import React from "react";
import { Button, Input } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import { GroupByMenuControl } from "./GroupByMenuControl";
import {
  VIEW_MODE_OPTIONS,
  type AllColKey,
  type DateDepth,
  type GroupByKey,
  type SortConfig,
  type ViewMode,
} from "./types";
import styles from "./table-shell.module.css";

interface PointerDragState {
  startOrder: AllColKey[];
  draggedCol: AllColKey;
  startIndex: number;
  targetIndex: number;
  deltaY: number;
  step: number;
}

interface TableToolbarProps {
  embedded: boolean;
  currentTab: "active" | "archived";
  hasAnyFilter: boolean;
  viewMode: ViewMode;
  searchQuery: string;
  filteredCount: number;
  totalCount: number;
  groupBy: GroupByKey;
  activeGroupByLabel: string;
  dateMaxDepth: DateDepth;
  amountSplitCount: number;
  groupByMenuOpen: boolean;
  sortConfig: SortConfig | null;
  sortMenuOpen: boolean;
  sortMenuAnchorKey: string | null;
  viewMenuOpen: boolean;
  menuColumns: Array<{ id: AllColKey; label: string }>;
  columnVisibility: Record<AllColKey, boolean>;
  pointerDrag: PointerDragState | null;
  viewWrapRef: React.RefObject<HTMLDivElement | null>;
  viewMenuRef: React.RefObject<HTMLDivElement | null>;
  groupByWrapRef: React.RefObject<HTMLDivElement | null>;
  justDraggedRef: React.RefObject<boolean>;
  onResetFilters: () => void;
  onSwitchTab: (tab: "active" | "archived") => void;
  onOpenAddRecord: () => void;
  onSwitchViewMode: (mode: ViewMode) => void;
  onSearchChange: (value: string) => void;
  onToggleGroupByMenu: () => void;
  onSelectGroupBy: (next: GroupByKey) => void;
  onOpenDateDepth: () => void;
  onOpenAmountSplits: () => void;
  onToggleSortMenu: (anchorEl: HTMLElement) => void;
  onToggleViewMenu: () => void;
  onViewItemMouseDown: (e: React.MouseEvent<HTMLDivElement>, colId: AllColKey) => void;
  onToggleColumnVisibility: (colId: AllColKey) => void;
}

export function TableToolbar({
  embedded,
  currentTab,
  hasAnyFilter,
  viewMode,
  searchQuery,
  filteredCount,
  totalCount,
  groupBy,
  activeGroupByLabel,
  dateMaxDepth,
  amountSplitCount,
  groupByMenuOpen,
  sortConfig,
  sortMenuOpen,
  sortMenuAnchorKey,
  viewMenuOpen,
  menuColumns,
  columnVisibility,
  pointerDrag,
  viewWrapRef,
  viewMenuRef,
  groupByWrapRef,
  justDraggedRef,
  onResetFilters,
  onSwitchTab,
  onOpenAddRecord,
  onSwitchViewMode,
  onSearchChange,
  onToggleGroupByMenu,
  onSelectGroupBy,
  onOpenDateDepth,
  onOpenAmountSplits,
  onToggleSortMenu,
  onToggleViewMenu,
  onViewItemMouseDown,
  onToggleColumnVisibility,
}: TableToolbarProps) {
  const tabName = currentTab === "active" ? "active" : "archived";
  const isToolbarSortActive = sortMenuOpen && sortMenuAnchorKey === "toolbar-sort";

  return (
    <>
      {!embedded ? (
        <div className={styles.topActions}>
          {hasAnyFilter ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              id="btn-reset-filters"
              className={styles.resetFiltersBtn}
              onClick={onResetFilters}
            >
              <span>Reset Filters</span>
              <QrewIcon name="close" size={12} />
            </Button>
          ) : null}

          <div className={styles.topRight}>
            <div className={styles.topSegmented} role="tablist">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                role="tab"
                aria-selected={currentTab === "active"}
                className={`${styles.topSegmentedBtn}${currentTab === "active" ? ` ${styles.topSegmentedBtnActive}` : ""}`}
                data-tab="active"
                id="tab-btn-active"
                title="View Active Clients"
                onClick={() => onSwitchTab("active")}
              >
                <span>Active Clients</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                role="tab"
                aria-selected={currentTab === "archived"}
                className={`${styles.topSegmentedBtn}${currentTab === "archived" ? ` ${styles.topSegmentedBtnActive}` : ""}`}
                data-tab="archived"
                id="tab-btn-archived"
                title="View Archived"
                onClick={() => onSwitchTab("archived")}
              >
                <span>Archived</span>
              </Button>
            </div>

            <Button
              type="button"
              variant="primary"
              size="md"
              className={styles.addRecordBtn}
              id="btn-add-record"
              title="Add a new expense record"
              onClick={onOpenAddRecord}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Add Record</span>
            </Button>
          </div>
        </div>
      ) : null}

      <div className={styles.toolbar}>
        <div className={styles.toolbarLeft}>
          <div className={styles.viewmodeControl} role="tablist" aria-label="View Mode">
            {VIEW_MODE_OPTIONS.map((mode) => (
              <Button
                key={mode.id}
                type="button"
                variant="ghost"
                size="sm"
                role="tab"
                aria-selected={viewMode === mode.id}
                id={`mode-btn-${mode.id}`}
                data-mode={mode.id}
                className={`${styles.viewmodeBtn}${viewMode === mode.id ? ` ${styles.viewmodeBtnActive}` : ""}`}
                title={`${mode.label} view`}
                onClick={() => onSwitchViewMode(mode.id)}
              >
                {mode.id === "list" ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="8" y1="6" x2="21" y2="6" />
                    <line x1="8" y1="12" x2="21" y2="12" />
                    <line x1="8" y1="18" x2="21" y2="18" />
                    <line x1="3" y1="6" x2="3.01" y2="6" />
                    <line x1="3" y1="12" x2="3.01" y2="12" />
                    <line x1="3" y1="18" x2="3.01" y2="18" />
                  </svg>
                ) : mode.id === "tree" ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 3v12" />
                    <circle cx="18" cy="6" r="3" />
                    <circle cx="6" cy="18" r="3" />
                    <path d="M18 9a9 9 0 0 1-9 9" />
                  </svg>
                ) : (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                  </svg>
                )}
                <span>{mode.label}</span>
              </Button>
            ))}
          </div>

          <div className={styles.searchWrap}>
            <Input
              type="text"
              size="md"
              id="expense-table-search"
              aria-label="Search expense records"
              containerClassName={styles.searchField}
              className={styles.searchInput}
              leftIcon={<QrewIcon name="search" size={14} />}
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              autoComplete="off"
            />
          </div>

          {!embedded ? (
            <div
              className={styles.metaBadge}
              id="ui-table-badge"
              title={`Showing ${filteredCount} of ${totalCount} ${tabName} records`}
            >
              {filteredCount === totalCount
                ? `${totalCount} ${currentTab === "active" ? "Active" : "Archived"}`
                : `${filteredCount}/${totalCount} ${currentTab === "active" ? "Active" : "Archived"}`}
            </div>
          ) : null}
        </div>

        <div className={styles.toolbarRight}>
          {viewMode === "tree" || viewMode === "folder" ? (
            <GroupByMenuControl
              wrapRef={groupByWrapRef}
              menuOpen={groupByMenuOpen}
              onToggleMenu={onToggleGroupByMenu}
              groupBy={groupBy}
              activeGroupByLabel={activeGroupByLabel}
              dateMaxDepth={dateMaxDepth}
              amountSplitCount={amountSplitCount}
              onSelectGroupBy={onSelectGroupBy}
              onOpenDateDepth={onOpenDateDepth}
              onOpenAmountSplits={onOpenAmountSplits}
            />
          ) : null}

          <div className={styles.sortDropdownWrap}>
            <span className={styles.sortByLabel}>Sort by:</span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={`${styles.sortToggleBtn}${isToolbarSortActive ? ` ${styles.sortToggleBtnActive}` : ""}`}
              id="btn-sort-toggle"
              data-th-sort-trigger="true"
              aria-expanded={isToolbarSortActive}
              title="Sort records"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSortMenu(e.currentTarget);
              }}
            >
              <span id="current-sort-label">{sortConfig ? sortConfig.label : "Default"}</span>
              <svg className={styles.sortChevronIcon} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </Button>
          </div>

          <div className={styles.viewDropdownWrap} ref={viewWrapRef}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className={`${styles.viewToggleBtn}${viewMenuOpen ? ` ${styles.viewToggleBtnActive}` : ""}`}
              id="btn-view-toggle"
              aria-expanded={viewMenuOpen}
              title="Customize Columns"
              onClick={(e) => {
                e.stopPropagation();
                onToggleViewMenu();
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="21" y1="4" x2="14" y2="4" />
                <line x1="10" y1="4" x2="3" y2="4" />
                <line x1="21" y1="12" x2="12" y2="12" />
                <line x1="8" y1="12" x2="3" y2="12" />
                <line x1="21" y1="20" x2="16" y2="20" />
                <line x1="12" y1="20" x2="3" y2="20" />
                <line x1="14" y1="1" x2="14" y2="7" />
                <line x1="8" y1="9" x2="8" y2="15" />
                <line x1="16" y1="17" x2="16" y2="23" />
              </svg>
              <span>View</span>
            </Button>

            <div
              ref={viewMenuRef}
              role="menu"
              aria-label="Customize columns"
              className={`${styles.viewMenu}${viewMenuOpen ? ` ${styles.viewMenuOpen}` : ""}${pointerDrag ? ` ${styles.viewMenuReordering}` : ""}`}
              id="ui-view-menu"
            >
              {menuColumns.map((col, idx) => {
                const isVisible = columnVisibility[col.id] !== false;
                const isPointerDragged = pointerDrag?.draggedCol === col.id;
                let transformStyle: string | undefined;
                if (pointerDrag) {
                  if (isPointerDragged) {
                    transformStyle = `translateY(${pointerDrag.deltaY}px) scale(1.015)`;
                  } else if (
                    pointerDrag.startIndex < pointerDrag.targetIndex &&
                    idx > pointerDrag.startIndex &&
                    idx <= pointerDrag.targetIndex
                  ) {
                    transformStyle = `translateY(-${pointerDrag.step}px)`;
                  } else if (
                    pointerDrag.startIndex > pointerDrag.targetIndex &&
                    idx >= pointerDrag.targetIndex &&
                    idx < pointerDrag.startIndex
                  ) {
                    transformStyle = `translateY(${pointerDrag.step}px)`;
                  }
                }

                return (
                  <div
                    key={col.id}
                    role="menuitemcheckbox"
                    aria-checked={isVisible}
                    tabIndex={viewMenuOpen ? 0 : -1}
                    data-view-menu-item="true"
                    className={`${styles.viewMenuItem}${isVisible ? "" : ` ${styles.viewMenuItemHidden}`}${isPointerDragged ? ` ${styles.viewMenuItemDragging}` : ""}`}
                    data-col={col.id}
                    style={{ "--local-drag-transform": transformStyle }}
                    onMouseDown={(e) => onViewItemMouseDown(e, col.id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (justDraggedRef.current) return;
                      onToggleColumnVisibility(col.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        onToggleColumnVisibility(col.id);
                      }
                    }}
                  >
                    <span className={styles.viewDragHandle} title="Drag to reorder column">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="9" cy="6" r="1.75" />
                        <circle cx="15" cy="6" r="1.75" />
                        <circle cx="9" cy="12" r="1.75" />
                        <circle cx="15" cy="12" r="1.75" />
                        <circle cx="9" cy="18" r="1.75" />
                        <circle cx="15" cy="18" r="1.75" />
                      </svg>
                    </span>
                    <span className={styles.viewItemName}>{col.label}</span>
                    <span className={styles.viewItemCheck}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
