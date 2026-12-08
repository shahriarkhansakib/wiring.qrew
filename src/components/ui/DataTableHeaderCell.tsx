"use client";

import React, { useRef, useState } from "react";
import type { DataTableSortDirection } from "./data-table-engine";
import styles from "./DataTable.module.css";

interface DataTableHeaderCellProps {
  colKey: string;
  header: string;
  align?: "left" | "right";
  sortable?: boolean;
  filterable?: boolean;
  sortDirection?: DataTableSortDirection;
  onSort?: () => void;
  includeValue: string;
  excludeValue: string;
  emptyOnly: boolean;
  onChangeInclude: (val: string) => void;
  onChangeExclude: (val: string) => void;
  onToggleEmpty: () => void;
}

export function DataTableHeaderCell({
  colKey,
  header,
  align = "left",
  sortable = false,
  filterable = false,
  sortDirection,
  onSort,
  includeValue,
  excludeValue,
  emptyOnly,
  onChangeInclude,
  onChangeExclude,
  onToggleEmpty,
}: DataTableHeaderCellProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [mode, setMode] = useState<"include" | "exclude">(excludeValue ? "exclude" : "include");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const effectiveMode: "include" | "exclude" =
    excludeValue && !includeValue
      ? "exclude"
      : includeValue && !excludeValue
        ? "include"
        : mode;
  const activeFilterValue = effectiveMode === "exclude" ? excludeValue : includeValue;
  const hasColumnQuery = Boolean(includeValue.trim() || excludeValue.trim());
  const isExpanded = searchOpen || hasColumnQuery;
  const isSorted = Boolean(sortDirection);

  const thClass = [styles.th, align === "right" ? styles.thRight : ""].filter(Boolean).join(" ");

  const handleOpenSearch = () => {
    if (isExpanded && !hasColumnQuery) {
      setSearchOpen(false);
      return;
    }
    setSearchOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleClear = () => {
    onChangeInclude("");
    onChangeExclude("");
    setSearchOpen(false);
  };

  const handleToggleMode = () => {
    const nextMode = effectiveMode === "include" ? "exclude" : "include";
    if (nextMode === "exclude") {
      onChangeExclude(includeValue);
      onChangeInclude("");
    } else {
      onChangeInclude(excludeValue);
      onChangeExclude("");
    }
    setMode(nextMode);
    inputRef.current?.focus();
  };

  return (
    <th
      key={colKey}
      className={thClass}
      aria-sort={
        isSorted ? (sortDirection === "asc" ? "ascending" : "descending") : undefined
      }
    >
      <div
        className={[styles.thInner, align === "right" ? styles.thInnerRight : ""]
          .filter(Boolean)
          .join(" ")}
      >
        {sortable && onSort ? (
          <button
            type="button"
            className={styles.sortButton}
            onClick={onSort}
            aria-label={`Sort by ${header}`}
            title={`Sort by ${header}`}
          >
            <span>{header}</span>
            {isSorted ? (
              <span aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>
            ) : null}
          </button>
        ) : (
          <span className={styles.thLabel}>{header}</span>
        )}

        {filterable || sortable ? (
          <div className={styles.thTools}>
            {filterable ? (
              <div
                className={[
                  styles.thSearchWrap,
                  isExpanded ? styles.thSearchOpen : "",
                  hasColumnQuery ? styles.thToolActive : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <button
                  type="button"
                  className={[styles.thToolBtn, hasColumnQuery ? styles.thToolBtnActive : ""]
                    .filter(Boolean)
                    .join(" ")}
                  aria-label={`Search ${header}`}
                  aria-expanded={isExpanded}
                  title={`Filter ${header}`}
                  onClick={handleOpenSearch}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                </button>
                {isExpanded ? (
                  <div className={styles.thSearchField}>
                    <button
                      type="button"
                      className={styles.thModeBtn}
                      aria-label={`Switch ${header} filter mode`}
                      aria-pressed={effectiveMode === "exclude"}
                      title={
                        effectiveMode === "exclude"
                          ? "Exclude matching rows"
                          : "Include matching rows"
                      }
                      onClick={handleToggleMode}
                    >
                      {effectiveMode === "exclude" ? "Ex" : "In"}
                    </button>
                    <input
                      ref={inputRef}
                      type="text"
                      className={styles.thSearchInput}
                      aria-label={`Filter ${header}`}
                      placeholder={effectiveMode === "exclude" ? "Exclude..." : "Search..."}
                      value={activeFilterValue}
                      onChange={(e) => {
                        if (effectiveMode === "exclude") onChangeExclude(e.target.value);
                        else onChangeInclude(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          handleClear();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className={styles.thClearBtn}
                      aria-label={`Clear ${header} filter`}
                      title="Clear filter"
                      onClick={handleClear}
                    >
                      ×
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {filterable ? (
              <button
                type="button"
                className={[styles.thToolBtn, emptyOnly ? styles.thToolBtnActive : ""]
                  .filter(Boolean)
                  .join(" ")}
                aria-label={`Filter empty ${header}`}
                aria-pressed={emptyOnly}
                title={`Filter empty records in ${header}`}
                onClick={onToggleEmpty}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                </svg>
              </button>
            ) : null}

            {sortable && onSort ? (
              <button
                type="button"
                className={[styles.thToolBtn, isSorted ? styles.thToolBtnActive : ""]
                  .filter(Boolean)
                  .join(" ")}
                aria-label={`Toggle sort for ${header}`}
                aria-pressed={isSorted}
                title={
                  isSorted
                    ? `Sorted ${sortDirection === "asc" ? "ascending" : "descending"}`
                    : `Sort by ${header}`
                }
                onClick={onSort}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m3 16 4 4 4-4" />
                  <path d="M7 20V4" />
                  <path d="m21 8-4-4-4 4" />
                  <path d="M17 4v16" />
                </svg>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </th>
  );
}
