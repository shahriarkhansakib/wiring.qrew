"use client";

import React, { useState } from "react";
import { Badge, Button, DropdownMenu, Input, QrewIcon, type DropdownMenuEntry } from "@/components/ui";
import type {
  Column,
  ComputedDocument,
  DocumentError,
  InvoiceDocument,
  TokenId,
} from "@/lib/formula";
import { DocumentRowItem } from "./DocumentRowItem";
import { SectionFooterRows } from "./SectionFooterRows";
import { SectionHeaderRow } from "./SectionHeaderRow";
import type { FormulaTarget, InvoiceDocumentCapabilities } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface DocumentTableProps {
  document: InvoiceDocument;
  computed: ComputedDocument | null;
  currency: string;
  capabilities: InvoiceDocumentCapabilities;
  selectedTarget: FormulaTarget | null;
  errorsByLocation: Map<string, DocumentError[]>;
  onSelectFormulaTarget: (target: FormulaTarget) => void;
  onEditColumn: (col: Column) => void;
  onReorderColumn: (colId: TokenId, toIndex: number) => void;
  onRequestDeleteColumn: (col: Column) => void;
  onUpdateSectionTitle: (sectionId: TokenId, title: string) => void;
  onMoveSection: (sectionId: TokenId, toIndex: number) => void;
  onRequestDeleteSection: (sectionId: TokenId) => void;
  onAddRow: (sectionId: TokenId, origin: "template" | "custom") => void;
  onAddCharge: (sectionId: TokenId) => void;
  onCellChange: (sectionId: TokenId, rowId: TokenId, colId: TokenId, value: string) => void;
  onToggleLock: (sectionId: TokenId, rowId: TokenId) => void;
  onMoveRow: (fromSectionId: TokenId, rowId: TokenId, toSectionId: TokenId, toIndex?: number) => void;
  onRequestDeleteRow: (sectionId: TokenId, rowId: TokenId) => void;
  onUpdateChargeLabel: (sectionId: TokenId, chargeId: TokenId, label: string) => void;
  onRequestDeleteCharge: (sectionId: TokenId, chargeId: TokenId) => void;
  onUpdateSubtotalLabel: (sectionId: TokenId, label: string) => void;
  onUpdateGrandTotalLabel: (label: string) => void;
  onDropReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
}

const ALIGN_CLASS: Record<Column["align"], string> = {
  left: styles.alignLeft,
  center: styles.alignCenter,
  right: styles.alignRight,
};

export function DocumentTable({
  document,
  computed,
  currency,
  capabilities,
  selectedTarget,
  errorsByLocation,
  onSelectFormulaTarget,
  onEditColumn,
  onReorderColumn,
  onRequestDeleteColumn,
  onUpdateSectionTitle,
  onMoveSection,
  onRequestDeleteSection,
  onAddRow,
  onAddCharge,
  onCellChange,
  onToggleLock,
  onMoveRow,
  onRequestDeleteRow,
  onUpdateChargeLabel,
  onRequestDeleteCharge,
  onUpdateSubtotalLabel,
  onUpdateGrandTotalLabel,
  onDropReservedRow,
}: DocumentTableProps) {
  const [dragRow, setDragRow] = useState<{ sectionId: TokenId; rowId: TokenId } | null>(null);
  const [dragOverRowId, setDragOverRowId] = useState<TokenId | null>(null);

  const amountColIndex = Math.max(
    0,
    document.columns.findIndex((c) => c.role === "amount"),
  );
  const hasAnyTotaledCol = document.columns.some((c) => c.totaled);
  const grandTotalErrors = errorsByLocation.get("grandTotal");
  const isGrandTotalSelected = selectedTarget?.kind === "grandTotal";
  const sectionStartSerials = document.sections.reduce<number[]>((acc, _sec, idx) => {
    if (idx === 0) return [0];
    const prevStart = acc[idx - 1] ?? 0;
    const prevLen = document.sections[idx - 1]?.rows.length ?? 0;
    return [...acc, prevStart + prevLen];
  }, []);

  return (
    <div className={styles.tableOuter}>
      <table className={styles.docTable} aria-label="Invoice document lines">
        <thead>
          <tr>
            {document.columns.map((col, idx) => {
              const colErrors = errorsByLocation.get(`column:${col.id}`);
              const menuItems: DropdownMenuEntry[] = [
                { id: "edit", label: "Configure column", onSelect: () => onEditColumn(col) },
                ...(capabilities.formulas && col.type === "number"
                  ? [
                      {
                        id: "formula",
                        label: "Edit column formula",
                        onSelect: () => onSelectFormulaTarget({ kind: "column", columnId: col.id }),
                      },
                    ]
                  : []),
                { id: "sep-1", type: "separator" },
                {
                  id: "left",
                  label: "Move left",
                  disabled: idx === 0,
                  onSelect: () => onReorderColumn(col.id, idx - 1),
                },
                {
                  id: "right",
                  label: "Move right",
                  disabled: idx >= document.columns.length - 1,
                  onSelect: () => onReorderColumn(col.id, idx + 1),
                },
                ...(col.role !== "amount"
                  ? [
                      { id: "sep-2", type: "separator" as const },
                      {
                        id: "delete",
                        label: "Delete column",
                        danger: true,
                        onSelect: () => onRequestDeleteColumn(col),
                      },
                    ]
                  : []),
              ];

              return (
                <th
                  key={col.id}
                  data-location={`column:${col.id}`}
                  style={{
                    "--local-col-width": col.width ? `${col.width}px` : "auto",
                  }}
                  className={`${styles.thCell} ${ALIGN_CLASS[col.align]} ${
                    colErrors?.length ? styles.cellError : ""
                  }`.trim()}
                >
                  <div className={styles.thInner}>
                    <span className={styles.thLabelGroup}>
                      <span>{col.label}</span>
                      {col.role === "amount" && currency ? (
                        <Badge variant="neutral">{currency}</Badge>
                      ) : null}
                      {col.formula !== null ? <Badge variant="info">fx</Badge> : null}
                    </span>
                    {capabilities.columns ? (
                      <DropdownMenu
                        align="right"
                        trigger={
                          <Button
                            size="sm"
                            variant="ghost"
                            iconOnly
                            aria-label={`Column ${col.label} actions`}
                          >
                            <QrewIcon name="chevronDown" size={12} />
                          </Button>
                        }
                        items={menuItems}
                      />
                    ) : null}
                  </div>
                  {colErrors?.map((err, i) => (
                    <div key={i} className={styles.inlineErrorText}>
                      {err.message}
                    </div>
                  ))}
                </th>
              );
            })}
            <th className={styles.thActionsCell}>Actions</th>
          </tr>
        </thead>

        <tbody>
          {document.sections.map((section, secIdx) => {
            const computedSection = computed?.sections[secIdx];
            return (
              <React.Fragment key={section.id}>
                <SectionHeaderRow
                  section={section}
                  sectionIndex={secIdx}
                  sectionCount={document.sections.length}
                  colSpan={document.columns.length + 1}
                  capabilities={capabilities}
                  onUpdateTitle={onUpdateSectionTitle}
                  onMoveSection={onMoveSection}
                  onDeleteSection={onRequestDeleteSection}
                  onAddRow={onAddRow}
                  onAddCharge={onAddCharge}
                  onDropReservedRow={onDropReservedRow}
                />

                {section.rows.map((row, rIdx) => {
                  const serialNumber = (sectionStartSerials[secIdx] ?? 0) + rIdx + 1;
                  const computedRow = computedSection?.rows[rIdx];
                  return (
                    <DocumentRowItem
                      key={row.id}
                      sectionId={section.id}
                      row={row}
                      rowIndex={rIdx}
                      rowCount={section.rows.length}
                      serialNumber={serialNumber}
                      columns={document.columns}
                      computedCells={computedRow?.cells}
                      capabilities={capabilities}
                      selectedTarget={selectedTarget}
                      errorsByLocation={errorsByLocation}
                      isDragOver={dragOverRowId === row.id}
                      onCellChange={onCellChange}
                      onSelectFormulaTarget={onSelectFormulaTarget}
                      onToggleLock={onToggleLock}
                      onMoveRow={(sId, rId, dir) =>
                        onMoveRow(sId, rId, sId, dir === "up" ? rIdx - 1 : rIdx + 1)
                      }
                      onDeleteRow={onRequestDeleteRow}
                      onDragStartRow={(sId, rId) => setDragRow({ sectionId: sId, rowId: rId })}
                      onDragOverRow={(rId) => setDragOverRowId(rId)}
                      onDropOnRow={(targetSecId, targetIndex) => {
                        if (dragRow && dragRow.rowId !== row.id) {
                          onMoveRow(dragRow.sectionId, dragRow.rowId, targetSecId, targetIndex);
                        }
                        setDragRow(null);
                        setDragOverRowId(null);
                      }}
                      onDragEndRow={() => {
                        setDragRow(null);
                        setDragOverRowId(null);
                      }}
                    />
                  );
                })}

                <SectionFooterRows
                  section={section}
                  computedSection={computedSection}
                  columns={document.columns}
                  amountColIndex={amountColIndex}
                  capabilities={capabilities}
                  selectedTarget={selectedTarget}
                  errorsByLocation={errorsByLocation}
                  onSelectFormulaTarget={onSelectFormulaTarget}
                  onUpdateChargeLabel={onUpdateChargeLabel}
                  onDeleteCharge={onRequestDeleteCharge}
                  onUpdateSubtotalLabel={onUpdateSubtotalLabel}
                />
              </React.Fragment>
            );
          })}

          {hasAnyTotaledCol ? (
            <tr className={styles.columnTotalsRow}>
              {document.columns.map((col) => (
                <td key={col.id} className={`${ALIGN_CLASS[col.align]} ${styles.mono}`.trim()}>
                  {col.totaled ? (computed?.columnTotals[col.id] ?? "0") : ""}
                </td>
              ))}
              <td />
            </tr>
          ) : null}

          <tr className={styles.grandTotalRow} data-location="grandTotal">
            <td colSpan={Math.max(1, amountColIndex)} className={styles.alignRight}>
              {capabilities.sections ? (
                <Input
                  size="sm"
                  value={document.grandTotal.label}
                  aria-label="Grand total label"
                  onChange={(e) => onUpdateGrandTotalLabel(e.target.value)}
                />
              ) : (
                document.grandTotal.label
              )}
            </td>
            <td className={styles.alignRight}>
              <div className={styles.cellWrap}>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!capabilities.formulas}
                  className={`${styles.cellButton} ${isGrandTotalSelected ? styles.cellSelected : ""} ${
                    grandTotalErrors?.length ? styles.cellError : ""
                  }`.trim()}
                  onClick={() => onSelectFormulaTarget({ kind: "grandTotal" })}
                >
                  {computed?.grandTotal.amount ?? "0"}
                </Button>
                {grandTotalErrors?.map((err, i) => (
                  <span key={i} className={styles.inlineErrorText}>
                    {err.message}
                  </span>
                ))}
              </div>
            </td>
            {document.columns.length - Math.max(1, amountColIndex) - 1 > 0 ? (
              <td colSpan={document.columns.length - Math.max(1, amountColIndex) - 1} />
            ) : null}
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
