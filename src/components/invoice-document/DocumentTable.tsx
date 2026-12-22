"use client";

import React, { useState } from "react";
import { Button, Input } from "@/components/ui";
import type { Column, ComputedDocument, DocumentError, TokenId } from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { DocumentRowItem } from "./DocumentRowItem";
import { DocumentTableHead } from "./DocumentTableHead";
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
  onResizeColumn: (colId: TokenId, width: number) => void;
  onReorderColumn: (colId: TokenId, toIndex: number) => void;
  onRequestDeleteColumn: (col: Column) => void;
  onUpdateSectionTitle: (sectionId: TokenId, title: string) => void;
  onMoveSection: (sectionId: TokenId, toIndex: number) => void;
  onRequestDeleteSection: (sectionId: TokenId) => void;
  onAddRow: (sectionId: TokenId, origin: "template" | "custom") => void;
  onInsertReservedRow: (reservedRowId: TokenId, sectionId: TokenId) => void;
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
  onResizeColumn,
  onReorderColumn,
  onRequestDeleteColumn,
  onUpdateSectionTitle,
  onMoveSection,
  onRequestDeleteSection,
  onAddRow,
  onInsertReservedRow,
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
  const [dragOverSectionId, setDragOverSectionId] = useState<TokenId | null>(null);

  const leadingColCount = capabilities.arrange ? 1 : 0;
  const totalTableCols = leadingColCount + document.columns.length + 1;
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

  const clearDragState = () => {
    setDragRow(null);
    setDragOverRowId(null);
    setDragOverSectionId(null);
  };

  return (
    <div className={styles.tableOuter}>
      <table className={styles.docTable} aria-label="Invoice document lines">
        <DocumentTableHead
          columns={document.columns}
          currency={currency}
          capabilities={capabilities}
          errorsByLocation={errorsByLocation}
          alignClass={ALIGN_CLASS}
          onSelectFormulaTarget={onSelectFormulaTarget}
          onEditColumn={onEditColumn}
          onResizeColumn={onResizeColumn}
          onReorderColumn={onReorderColumn}
          onRequestDeleteColumn={onRequestDeleteColumn}
        />

        <tbody>
          {document.sections.map((section, secIdx) => {
            const computedSection = computed?.sections[secIdx];
            return (
              <React.Fragment key={section.id}>
                <SectionHeaderRow
                  section={section}
                  sectionIndex={secIdx}
                  sectionCount={document.sections.length}
                  colSpan={totalTableCols}
                  columns={document.columns}
                  reservedRows={document.reservedRows}
                  capabilities={capabilities}
                  isRowDragOver={dragOverSectionId === section.id}
                  onUpdateTitle={onUpdateSectionTitle}
                  onMoveSection={onMoveSection}
                  onDeleteSection={onRequestDeleteSection}
                  onAddRow={onAddRow}
                  onInsertReservedRow={onInsertReservedRow}
                  onAddCharge={onAddCharge}
                  onDropReservedRow={onDropReservedRow}
                  onRowDragOverSection={(sId) => {
                    setDragOverRowId(null);
                    setDragOverSectionId(sId);
                  }}
                  onDropRowOnSection={(targetSecId) => {
                    if (dragRow) {
                      onMoveRow(dragRow.sectionId, dragRow.rowId, targetSecId);
                    }
                    clearDragState();
                  }}
                />

                {section.rows.length === 0 ? (
                  <tr
                    className={`${styles.emptySectionRow} ${
                      dragOverSectionId === section.id ? styles.sectionDragOver : ""
                    }`.trim()}
                    onDragOver={(e) => {
                      if (e.dataTransfer.types.includes("application/x-qrew-reserved")) {
                        e.preventDefault();
                        setDragOverSectionId(section.id);
                        return;
                      }
                      if (capabilities.arrange && dragRow) {
                        e.preventDefault();
                        setDragOverSectionId(section.id);
                      }
                    }}
                    onDrop={(e) => {
                      const reservedId = e.dataTransfer.getData("application/x-qrew-reserved");
                      if (reservedId) {
                        e.preventDefault();
                        onDropReservedRow(reservedId, section.id);
                        clearDragState();
                        return;
                      }
                      if (capabilities.arrange && dragRow) {
                        e.preventDefault();
                        onMoveRow(dragRow.sectionId, dragRow.rowId, section.id, 0);
                        clearDragState();
                      }
                    }}
                  >
                    <td colSpan={totalTableCols}>
                      {capabilities.arrange || capabilities.rows
                        ? "No rows yet. Drop a row here or use + Row above."
                        : "No rows in this section."}
                    </td>
                  </tr>
                ) : (
                  section.rows.map((row, rIdx) => {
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
                        onDragOverRow={(rId) => {
                          setDragOverSectionId(null);
                          setDragOverRowId(rId);
                        }}
                        onDropOnRow={(targetSecId, targetIndex) => {
                          if (dragRow && dragRow.rowId !== row.id) {
                            onMoveRow(dragRow.sectionId, dragRow.rowId, targetSecId, targetIndex);
                          }
                          clearDragState();
                        }}
                        onDragEndRow={clearDragState}
                      />
                    );
                  })
                )}

                <SectionFooterRows
                  section={section}
                  sectionIndex={secIdx}
                  computedSection={computedSection}
                  columns={document.columns}
                  amountColIndex={amountColIndex}
                  leadingColCount={leadingColCount}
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
              {capabilities.arrange ? <td /> : null}
              {document.columns.map((col) => (
                <td key={col.id} className={`${ALIGN_CLASS[col.align]} ${styles.mono}`.trim()}>
                  {col.totaled ? (computed?.columnTotals[col.id] ?? "0") : ""}
                </td>
              ))}
              <td />
            </tr>
          ) : null}

          <tr className={styles.grandTotalRow} data-location="grandTotal">
            <td colSpan={leadingColCount + Math.max(1, amountColIndex)} className={styles.alignRight}>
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
                  <span className={styles.fxCue} aria-hidden="true">
                    fx
                  </span>
                  <span>{computed?.grandTotal.amount ?? "0"}</span>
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
