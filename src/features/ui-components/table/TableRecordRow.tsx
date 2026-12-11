"use client";

import React from "react";
import { Button, splitHighlightSegments } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { ExpenseRecord } from "@/lib/types";
import type { AllColKey, ColKey, ViewMode } from "./types";
import styles from "./table-grid.module.css";

function renderHighlightedText(text: string, queries: string[]): React.ReactNode {
  if (!text) return "";
  const segments = splitHighlightSegments(text, queries);
  if (segments.length === 1 && !segments[0]?.match) return text;

  return segments.map((segment, idx) =>
    segment.match ? (
      <mark key={idx} className={styles.searchHighlight}>
        {segment.text}
      </mark>
    ) : (
      <React.Fragment key={idx}>{segment.text}</React.Fragment>
    ),
  );
}

interface TableRecordRowProps {
  item: ExpenseRecord;
  orderedColumns: Array<{ id: AllColKey; label: string }>;
  isColumnShown: (colId: AllColKey) => boolean;
  activeCellFilters: Record<ColKey, string | null>;
  columnFilters: Record<ColKey, string>;
  searchQuery: string;
  isActionsExpanded: boolean;
  viewMode: ViewMode;
  onCellClick: (col: ColKey, value: string) => void;
  onOpenDetails: (key: string, type: string) => void;
  onEditRecord: (item: ExpenseRecord) => void;
  onArchiveRecord: (item: ExpenseRecord) => void;
  onUnarchiveRecord: (item: ExpenseRecord) => void;
  onDeleteRecord: (item: ExpenseRecord) => void;
}

export function TableRecordRow({
  item,
  orderedColumns,
  isColumnShown,
  activeCellFilters,
  columnFilters,
  searchQuery,
  isActionsExpanded,
  viewMode,
  onCellClick,
  onOpenDetails,
  onEditRecord,
  onArchiveRecord,
  onUnarchiveRecord,
  onDeleteRecord,
}: TableRecordRowProps) {
  const filterableKeyProps = (col: ColKey, val: string) =>
    val && val !== "-"
      ? {
          tabIndex: 0,
          onKeyDown: (e: React.KeyboardEvent<HTMLTableCellElement>) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onCellClick(col, val);
            }
          },
        }
      : {};

  const detailsSpanProps = (key: string, type: string) =>
    key && key !== "-"
      ? {
          role: "button" as const,
          tabIndex: 0,
          onClick: (e: React.MouseEvent) => {
            e.stopPropagation();
            onOpenDetails(key, type);
          },
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              onOpenDetails(key, type);
            }
          },
        }
      : {};

  return (
    <tr data-id={item.id}>
      {orderedColumns.map((col) => {
        if (!isColumnShown(col.id)) return null;

        if (col.id === "recordId") {
          return (
            <td
              key="recordId"
              className={`${styles.filterableCell}${activeCellFilters.recordId === item.recordId ? ` ${styles.cellFilterActive}` : ""}`}
              data-col="recordId"
              title={`Click to filter by ${item.recordId}`}
              onClick={() => onCellClick("recordId", item.recordId)}
              {...filterableKeyProps("recordId", item.recordId)}
            >
              <span className={styles.recordIdBadge}>
                {renderHighlightedText(item.recordId, [columnFilters.recordId, searchQuery])}
              </span>
            </td>
          );
        }

        if (col.id === "spentBy") {
          return (
            <td
              key="spentBy"
              className={`${styles.filterableCell}${activeCellFilters.spentBy === item.spentBy ? ` ${styles.cellFilterActive}` : ""}`}
              data-col="spentBy"
              title={`Click cell to filter by ${item.spentBy}`}
              onClick={() => onCellClick("spentBy", item.spentBy)}
              {...filterableKeyProps("spentBy", item.spentBy)}
            >
              <span
                className={styles.cellTextInteractive}
                data-action="details"
                data-type="Member"
                data-key={item.spentBy}
                title="Click to view details modal"
                {...detailsSpanProps(item.spentBy, "Member")}
              >
                {renderHighlightedText(item.spentBy, [columnFilters.spentBy, searchQuery])}
              </span>
            </td>
          );
        }

        if (col.id === "category") {
          return (
            <td
              key="category"
              className={`${styles.filterableCell}${activeCellFilters.category === item.category ? ` ${styles.cellFilterActive}` : ""}`}
              data-col="category"
              title={`Click cell to filter by ${item.category}`}
              onClick={() => onCellClick("category", item.category)}
              {...filterableKeyProps("category", item.category)}
            >
              <span
                className={`${styles.cellTextInteractive} ${styles.categoryBadge}`}
                data-action="details"
                data-type="Category"
                data-key={item.category}
                title="Click to view details modal"
                {...detailsSpanProps(item.category, "Category")}
              >
                {renderHighlightedText(item.category, [columnFilters.category, searchQuery])}
              </span>
            </td>
          );
        }

        if (col.id === "amount") {
          return (
            <td
              key="amount"
              className={`${styles.filterableCell} ${styles.amountCell}${activeCellFilters.amount === item.amount ? ` ${styles.cellFilterActive}` : ""}`}
              data-col="amount"
              title={`Click to filter by ${item.amount}`}
              onClick={() => onCellClick("amount", item.amount)}
              {...filterableKeyProps("amount", item.amount)}
            >
              {renderHighlightedText(item.amount, [columnFilters.amount, searchQuery])}
            </td>
          );
        }

        if (col.id === "date") {
          return (
            <td
              key="date"
              className={`${styles.dateCell} ${styles.filterableCell}${activeCellFilters.date === item.date ? ` ${styles.cellFilterActive}` : ""}`}
              data-col="date"
              title={`Click to filter by ${item.date}`}
              onClick={() => onCellClick("date", item.date)}
              {...filterableKeyProps("date", item.date)}
            >
              {renderHighlightedText(item.date, [columnFilters.date, searchQuery])}
            </td>
          );
        }

        if (col.id === "archivedAt") {
          const archivedValue = item.archivedAt || "-";
          return (
            <td
              key="archivedAt"
              className={`${styles.dateCell} ${styles.filterableCell}${activeCellFilters.archivedAt === archivedValue ? ` ${styles.cellFilterActive}` : ""}`}
              data-col="archivedAt"
              title={archivedValue !== "-" ? `Click to filter by ${archivedValue}` : undefined}
              onClick={() => onCellClick("archivedAt", archivedValue)}
              {...filterableKeyProps("archivedAt", archivedValue)}
            >
              {renderHighlightedText(archivedValue, [columnFilters.archivedAt, searchQuery])}
            </td>
          );
        }

        if (col.id === "file") {
          return (
            <td
              key="file"
              className={`${styles.filterableCell}${activeCellFilters.file === item.file ? ` ${styles.cellFilterActive}` : ""}`}
              data-col="file"
              title={`Click cell to filter by ${item.file}`}
              onClick={() => onCellClick("file", item.file)}
              {...filterableKeyProps("file", item.file)}
            >
              <span
                className={`${styles.cellTextInteractive} ${styles.fileBadge}`}
                data-action="details"
                data-type="File"
                data-key={item.file}
                title="Click to view details modal"
                {...detailsSpanProps(item.file, "File")}
              >
                {renderHighlightedText(item.file, [columnFilters.file, searchQuery])}
              </span>
            </td>
          );
        }

        return (
          <td
            key="actions"
            data-col="actions"
            className={isActionsExpanded && viewMode === "list" ? styles.actionsExpanded : undefined}
          >
            <div className={styles.tableActions}>
              {item.archived ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={`${styles.actionPill} ${styles.actionUnarchive}`}
                    data-action="unarchive"
                    title="Restore to Active Clients"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUnarchiveRecord(item);
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                      <path d="M21 3v5h-5" />
                      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                      <path d="M3 21v-5h5" />
                    </svg>
                    <span>Unarchive</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={`${styles.actionPill} ${styles.actionDelete}`}
                    data-action="delete"
                    title="Delete record permanently"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteRecord(item);
                    }}
                  >
                    <QrewIcon name="trash" />
                    <span>Delete</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={`${styles.actionPill} ${styles.actionEdit}`}
                    data-action="edit"
                    title="Edit expense record"
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditRecord(item);
                    }}
                  >
                    <QrewIcon name="edit" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={`${styles.actionPill} ${styles.actionArchive}`}
                    data-action="archive"
                    title="Archive expense record"
                    onClick={(e) => {
                      e.stopPropagation();
                      onArchiveRecord(item);
                    }}
                  >
                    <QrewIcon name="archive" />
                    <span>Archive</span>
                  </Button>
                </>
              )}
            </div>
          </td>
        );
      })}
    </tr>
  );
}
