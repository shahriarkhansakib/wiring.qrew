"use client";

import React from "react";
import { DataTableHeaderMenu, type DataTableHeaderMenuProps } from "./DataTableHeaderMenu";
import styles from "./DataTable.module.css";

interface DataTableHeaderCellProps extends DataTableHeaderMenuProps {
  align?: "left" | "right";
  /** Clicking the label steps through ascending, descending and unsorted. */
  onSort: () => void;
}

export function DataTableHeaderCell({ align = "left", onSort, ...menu }: DataTableHeaderCellProps) {
  const { header, sortable, filterable, sortDirection } = menu;

  return (
    <th
      className={[styles.th, align === "right" ? styles.thRight : ""].filter(Boolean).join(" ")}
      aria-sort={
        sortDirection ? (sortDirection === "asc" ? "ascending" : "descending") : undefined
      }
    >
      <div
        className={[styles.thInner, align === "right" ? styles.thInnerRight : ""]
          .filter(Boolean)
          .join(" ")}
      >
        {sortable ? (
          <button
            type="button"
            className={styles.sortButton}
            onClick={onSort}
            aria-label={`Sort by ${header}`}
            title={`Sort by ${header}`}
          >
            <span>{header}</span>
            {sortDirection ? (
              <span aria-hidden="true">{sortDirection === "asc" ? "↑" : "↓"}</span>
            ) : null}
          </button>
        ) : (
          <span className={styles.thLabel}>{header}</span>
        )}
        {filterable || sortable ? <DataTableHeaderMenu {...menu} /> : null}
      </div>
    </th>
  );
}
