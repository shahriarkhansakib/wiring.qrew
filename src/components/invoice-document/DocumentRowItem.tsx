"use client";

import React from "react";
import { Button, Input, QrewIcon, Select } from "@/components/ui";
import type { Column, DocumentError, Row, TokenId } from "@/lib/formula";
import { isValidNumericInput, sanitizeTransientNumeric } from "./ops/numeric-input";
import { canDeleteRow, canEditRowCells } from "./ops/row-permissions";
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
  const rowEditable = canEditRowCells(row, capabilities);
  const isRowSelected =
    selectedTarget?.kind === "row" &&
    selectedTarget.sectionId === sectionId &&
    selectedTarget.rowId === row.id;
  const rowErrors = errorsByLocation.get(`row:${sectionId}:${row.id}`);
  const deletable = canDeleteRow(row, capabilities);

  return (
    <tr
      data-location={`row:${sectionId}:${row.id}`}
      draggable={capabilities.arrange}
      onDragStart={(e) => {
        e.dataTransfer.setData("application/x-qrew-row", row.id);
        onDragStartRow(sectionId, row.id);
      }}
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
      {capabilities.arrange ? (
        <td className={styles.dragCell}>
          <span
            className={styles.dragHandle}
            tabIndex={0}
            role="button"
            title="Drag to reorder (Alt+Up / Alt+Down)"
            aria-label={`Reorder row ${serialNumber}`}
            onKeyDown={(e) => {
              if (!e.altKey) return;
              if (e.key === "ArrowUp" && rowIndex > 0) {
                e.preventDefault();
                onMoveRow(sectionId, row.id, "up");
              } else if (e.key === "ArrowDown" && rowIndex < rowCount - 1) {
                e.preventDefault();
                onMoveRow(sectionId, row.id, "down");
              }
            }}
          >
            <QrewIcon name="menu" size={14} />
          </span>
        </td>
      ) : null}

      {columns.map((col) => {
        const alignCls = ALIGN_CLASS[col.align];
        const cellErrs = errorsByLocation.get(`cell:${sectionId}:${row.id}:${col.id}`);
        const isAmountWithRowFormula = col.role === "amount" && row.formula !== null;
        const isCalculated = col.formula !== null || isAmountWithRowFormula;
        const canEditRowFormula =
          col.role === "amount" && capabilities.formulas && !row.locked;

        if (col.type === "serial") {
          return (
            <td key={col.id} className={`${alignCls} ${styles.mono} ${styles.serialCell}`.trim()}>
              {computedCells?.[col.id] ?? String(serialNumber)}
            </td>
          );
        }

        const rawValue = row.cells[col.id] ?? "";
        const displayValue = isCalculated ? (computedCells?.[col.id] ?? rawValue) : rawValue;

        return (
          <td
            key={col.id}
            className={`${alignCls} ${isCalculated ? styles.calculatedCell : styles.editableCell}`.trim()}
          >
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
                  <span className={styles.fxCue} aria-hidden="true">
                    fx
                  </span>
                  <span>{displayValue || "0"}</span>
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
                <div className={styles.inputWithFx}>
                  <Input
                    size="sm"
                    type={col.type === "date" ? "date" : "text"}
                    inputMode={col.type === "number" ? "decimal" : undefined}
                    disabled={!rowEditable}
                    value={rawValue}
                    className={`${col.type === "number" ? styles.mono : ""} ${
                      cellErrs?.length ? styles.cellError : ""
                    }`.trim()}
                    aria-label={`${col.label} row ${serialNumber}`}
                    onFocus={() => {
                      if (canEditRowFormula) {
                        onSelectFormulaTarget({ kind: "row", sectionId, rowId: row.id });
                      }
                    }}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (col.type === "number" && !isValidNumericInput(next)) return;
                      onCellChange(sectionId, row.id, col.id, next);
                    }}
                    onBlur={() => {
                      if (col.type !== "number" || !rowEditable) return;
                      const complete = sanitizeTransientNumeric(rawValue);
                      if (complete !== rawValue) onCellChange(sectionId, row.id, col.id, complete);
                    }}
                  />
                  {canEditRowFormula ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      className={`${styles.fxTriggerButton} ${isRowSelected ? styles.cellSelected : ""}`.trim()}
                      title="Edit row amount formula"
                      aria-label={`Edit formula for row ${serialNumber}`}
                      onClick={() => onSelectFormulaTarget({ kind: "row", sectionId, rowId: row.id })}
                    >
                      fx
                    </Button>
                  ) : null}
                </div>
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
          {capabilities.rows ? (
            <Button
              size="sm"
              variant={row.locked ? "secondary" : "ghost"}
              iconOnly
              title={row.locked ? "Unlock row" : "Lock row"}
              aria-label={row.locked ? `Unlock row ${serialNumber}` : `Lock row ${serialNumber}`}
              onClick={() => onToggleLock(sectionId, row.id)}
            >
              <QrewIcon name={row.locked ? "lock" : "unlock"} size={14} />
            </Button>
          ) : null}
          {deletable ? (
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              title="Delete row"
              aria-label={`Delete row ${serialNumber}`}
              onClick={() => onDeleteRow(sectionId, row.id)}
            >
              <QrewIcon name="trash" size={14} />
            </Button>
          ) : null}
        </div>
      </td>
    </tr>
  );
});
