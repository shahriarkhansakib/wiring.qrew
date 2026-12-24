"use client";

import React, { useEffect, useRef, useState } from "react";
import { Badge } from "./badge";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { formatDataTableCount, type DataTableSortState } from "./data-table-engine";
import { Input } from "./input";
import { Toolbar } from "./toolbar";
import styles from "./DataTable.module.css";

export interface DataTableToolbarColumnMeta {
  key: string;
  header: string;
  sortable?: boolean;
  hideable?: boolean;
}

interface DataTableToolbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  searchAriaLabel: string;
  totalCount: number;
  visibleCount: number;
  hasAnyFilter: boolean;
  onResetFilters: () => void;
  columns: readonly DataTableToolbarColumnMeta[];
  columnVisibility: Record<string, boolean>;
  onToggleColumn: (key: string) => void;
  sort: DataTableSortState | null;
  onSelectSort: (next: DataTableSortState | null) => void;
  toolbarActions?: React.ReactNode;
  pageOnly: boolean;
}

export function DataTableToolbar({
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  totalCount,
  visibleCount,
  hasAnyFilter,
  onResetFilters,
  columns,
  columnVisibility,
  onToggleColumn,
  sort,
  onSelectSort,
  toolbarActions,
  pageOnly,
}: DataTableToolbarProps) {
  const [sortOpen, setSortOpen] = useState(false);
  const [colsOpen, setColsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const sortableCols = columns.filter((c) => c.sortable);
  const hideableCols = columns.filter((c) => c.hideable !== false);
  const visibleHideableCount = hideableCols.filter((c) => columnVisibility[c.key] !== false).length;

  useEffect(() => {
    if (!sortOpen && !colsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setSortOpen(false);
        setColsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSortOpen(false);
        setColsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [sortOpen, colsOpen]);

  const activeSortCol = sort ? columns.find((c) => c.key === sort.key) : null;
  const sortLabel = activeSortCol
    ? `${activeSortCol.header} (${sort?.direction === "asc" ? "Asc" : "Desc"})`
    : "Default";

  return (
    <div ref={containerRef} className={styles.toolbarWrap}>
      <Toolbar
        start={
          <div className={styles.toolbarGroup}>
            <div className={styles.searchInputWrap}>
              <Input
                aria-label={searchAriaLabel}
                placeholder={searchPlaceholder}
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
            <Badge variant="neutral">
              {formatDataTableCount(visibleCount, totalCount, hasAnyFilter, pageOnly)}
            </Badge>
            {hasAnyFilter ? (
              <Button size="sm" variant="secondary" onClick={onResetFilters}>
                Reset Filters
              </Button>
            ) : null}
          </div>
        }
        end={
          <div className={styles.toolbarGroup}>
            {toolbarActions}
            {sortableCols.length > 0 ? (
              <div className={styles.popoverWrap}>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-expanded={sortOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setColsOpen(false);
                    setSortOpen((v) => !v);
                  }}
                >
                  {pageOnly ? "Sort this page" : "Sort"}: {sortLabel}
                </Button>
                {sortOpen ? (
                  <div className={styles.popoverMenu} role="menu" aria-label="Sort options">
                    {sortableCols.map((col) => (
                      <div key={col.key} className={styles.sortMenuRow}>
                        <span className={styles.sortMenuCol}>{col.header}</span>
                        <div className={styles.sortMenuBtns}>
                          <Button
                            size="sm"
                            variant={
                              sort?.key === col.key && sort.direction === "asc"
                                ? "primary"
                                : "ghost"
                            }
                            onClick={() => {
                              onSelectSort({ key: col.key, direction: "asc" });
                              setSortOpen(false);
                            }}
                          >
                            Asc
                          </Button>
                          <Button
                            size="sm"
                            variant={
                              sort?.key === col.key && sort.direction === "desc"
                                ? "primary"
                                : "ghost"
                            }
                            onClick={() => {
                              onSelectSort({ key: col.key, direction: "desc" });
                              setSortOpen(false);
                            }}
                          >
                            Desc
                          </Button>
                        </div>
                      </div>
                    ))}
                    {sort ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          onSelectSort(null);
                          setSortOpen(false);
                        }}
                      >
                        Reset Sort
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            {hideableCols.length > 1 ? (
              <div className={styles.popoverWrap}>
                <Button
                  size="sm"
                  variant="secondary"
                  aria-expanded={colsOpen}
                  aria-haspopup="menu"
                  onClick={() => {
                    setSortOpen(false);
                    setColsOpen((v) => !v);
                  }}
                >
                  Columns
                </Button>
                {colsOpen ? (
                  <div className={styles.popoverMenu} role="menu" aria-label="Column visibility">
                    {hideableCols.map((col) => {
                      const checked = columnVisibility[col.key] !== false;
                      const disableUncheck = checked && visibleHideableCount <= 1;
                      return (
                        <Checkbox
                          key={col.key}
                          label={col.header}
                          checked={checked}
                          disabled={disableUncheck}
                          onChange={() => onToggleColumn(col.key)}
                        />
                      );
                    })}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
