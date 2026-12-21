"use client";

import React from "react";
import { Badge, Button, DropdownMenu, Input, QrewIcon, Select, type DropdownMenuEntry } from "@/components/ui";
import type { Column, DocumentError, Row, TokenId } from "@/lib/formula";
import type { FormulaTarget, InvoiceDocumentCapabilities } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface DocumentRowItemProps {
  sectionId: TokenId;
  row: Row;
  rowIndex: number;
  rowCount: number;
  serialNumber: number;
  columns: readonly Column[];
  computedCells: Record<TokenId, string> | undefined;
  capabilities: InvoiceDocumentCapabilities;
  selectedTarget: FormulaTarget | null;
  errorsByLocation: Map<string, DocumentError[]>;
  isDragOver: boolean;
  onCellChange: (sectionId: TokenId, rowId: TokenId, colId: TokenId, value: string) => void;
  onSelectFormulaTarget: (target: FormulaTarget) => void;
  onToggleLock: (sectionId: TokenId, rowId: TokenId) => void;
  onMoveRow: (sectionId: TokenId, rowId: TokenId, direction: "up" | "down") => void;
  onDeleteRow: (sectionId: TokenId, rowId: TokenId) => void;
  onDragStartRow: (sectionId: TokenId, rowId: TokenId) => void;
  onDragOverRow: (rowId: TokenId) => void;
  onDropOnRow: (sectionId: TokenId, targetIndex: number) => void;
  onDragEndRow: () => void;
}

const ALIGN_CLASS: Record<Column["align"], string> = {
  left: styles.alignLeft,
  center: styles.alignCenter,
  right: styles.alignRight,
};

function canEditRow(row: Row, caps: InvoiceDocumentCapabilities): boolean {
  if (row.locked) return false;
  if (row.origin === "custom") return caps.oneOffRows;
  if (row.origin === "reserved") return caps.reservedRows || caps.rows;
  return caps.rows;
}

export const DocumentRowItem = React.memo(function DocumentRowItem({
  sectionId,
  row,
  rowIndex,
  rowCount,
  serialNumber,
  columns,
  computedCells,
  capabilities,
  selectedTarget,
  errorsByLocation,
  isDragOver,
  onCellChange,
  onSelectFormulaTarget,
  onToggleLock,
  onMoveRow,
  onDeleteRow,
  onDragStartRow,
  onDragOverRow,
  onDropOnRow,
  onDragEndRow,
}: DocumentRowItemProps) {
  const rowEditable = canEditRow(row, capabilities);
  const isRowSelected =
    selectedTarget?.kind === "row" &&
    selectedTarget.sectionId === sectionId &&
    selectedTarget.rowId === row.id;
  const rowErrors = errorsByLocation.get(`row:${sectionId}:${row.id}`);

  const menuItems: DropdownMenuEntry[] = [
    ...(capabilities.arrange
      ? [
          {
            id: "up",
            label: "Move up",
            disabled: rowIndex === 0,
            onSelect: () => onMoveRow(sectionId, row.id, "up"),
          },
          {
            id: "down",
            label: "Move down",
            disabled: rowIndex >= rowCount - 1,
            onSelect: () => onMoveRow(sectionId, row.id, "down"),
          },
        ]
      : []),
    ...(capabilities.rows
      ? [
          {
            id: "lock",
            label: row.locked ? "Unlock row" : "Lock row",
            onSelect: () => onToggleLock(sectionId, row.id),
          },
        ]
      : []),
    ...(capabilities.formulas && !row.locked
      ? [
          {
            id: "formula",
            label: "Edit row amount formula",
            onSelect: () => onSelectFormulaTarget({ kind: "row", sectionId, rowId: row.id }),
          },
        ]
      : []),
    ...(rowEditable || capabilities.rows
      ? [
          { id: "sep-del", type: "separator" as const },
          {
            id: "delete",
            label: "Delete row",
            danger: true,
            onSelect: () => onDeleteRow(sectionId, row.id),
          },
        ]
      : []),
  ];

  return (
    <tr
      draggable={capabilities.arrange}
      onDragStart={() => onDragStartRow(sectionId, row.id)}
      onDragEnd={onDragEndRow}
      onDragOver={(e) => {
        if (!capabilities.arrange) return;
        e.preventDefault();
        onDragOverRow(row.id);
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (capabilities.arrange) onDropOnRow(sectionId, rowIndex);
      }}
      className={`${styles.rowItem} ${row.locked ? styles.rowLocked : ""} ${
        isRowSelected ? styles.rowSelected : ""
      } ${isDragOver ? styles.rowDragOver : ""}`.trim()}
    >
      {columns.map((col) => {
        const alignCls = ALIGN_CLASS[col.align];
        const cellErrs = errorsByLocation.get(`cell:${sectionId}:${row.id}:${col.id}`);
        const isAmountWithRowFormula = col.role === "amount" && row.formula !== null;
        const isCalculated = col.formula !== null || isAmountWithRowFormula;

        if (col.type === "serial") {
          return (
            <td key={col.id} className={`${alignCls} ${styles.mono}`.trim()}>
              {computedCells?.[col.id] ?? String(serialNumber)}
            </td>
          );
        }

        const rawValue = row.cells[col.id] ?? "";
        const displayValue = isCalculated ? (computedCells?.[col.id] ?? rawValue) : rawValue;

        return (
          <td key={col.id} className={alignCls}>
            <div className={styles.cellWrap}>
              {isCalculated ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className={`${styles.cellButton} ${
                    col.role === "amount" && isRowSelected ? styles.cellSelected : ""
                  } ${cellErrs?.length || (col.role === "amount" && rowErrors?.length) ? styles.cellError : ""}`.trim()}
                  disabled={!capabilities.formulas}
                  onClick={() => {
                    if (col.role === "amount") {
                      onSelectFormulaTarget({ kind: "row", sectionId, rowId: row.id });
                    } else {
                      onSelectFormulaTarget({ kind: "column", columnId: col.id });
                    }
                  }}
                >
                  {displayValue || "0"}
                </Button>
              ) : col.type === "select" ? (
                <Select
                  size="sm"
                  disabled={!rowEditable}
                  value={rawValue}
                  aria-label={`${col.label} row ${serialNumber}`}
                  options={[
                    { value: "", label: "Select..." },
                    ...col.options.map((opt) => ({ value: opt, label: opt })),
                  ]}
                  onChange={(e) => onCellChange(sectionId, row.id, col.id, e.target.value)}
                />
              ) : (
                <Input
                  size="sm"
                  type={col.type === "date" ? "date" : "text"}
                  disabled={!rowEditable}
                  value={rawValue}
                  className={`${col.type === "number" ? styles.mono : ""} ${
                    cellErrs?.length ? styles.cellError : ""
                  }`.trim()}
                  aria-label={`${col.label} row ${serialNumber}`}
                  onChange={(e) => onCellChange(sectionId, row.id, col.id, e.target.value)}
                />
              )}

              {cellErrs?.map((err, i) => (
                <span key={i} className={styles.inlineErrorText}>
                  {err.message}
                </span>
              ))}
              {col.role === "amount" &&
                rowErrors?.map((err, i) => (
                  <span key={`r-${i}`} className={styles.inlineErrorText}>
                    {err.message}
                  </span>
                ))}
            </div>
          </td>
        );
      })}

      <td className={styles.alignRight}>
        <div className={styles.rowActions}>
          {row.locked ? <Badge variant="neutral">Locked</Badge> : null}
          {capabilities.arrange ? (
            <span className={styles.dragHandle} title="Drag to reorder">
              <QrewIcon name="menu" size={14} />
            </span>
          ) : null}
          {menuItems.length > 0 ? (
            <DropdownMenu
              align="right"
              trigger={
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  aria-label={`Row ${serialNumber} actions`}
                >
                  <QrewIcon name="chevronDown" size={12} />
                </Button>
              }
              items={menuItems}
            />
          ) : null}
        </div>
      </td>
    </tr>
  );
});
