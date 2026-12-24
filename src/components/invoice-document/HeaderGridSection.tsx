"use client";

import React, { useState } from "react";
import { Badge, Button, DropdownMenu, Input, QrewIcon, type DropdownMenuEntry } from "@/components/ui";
import type { DocumentError, TokenId } from "@/lib/formula";
import type { HeaderCell, InvoiceDocument } from "@/lib/invoice-file-values";
import {
  clearHeaderCell,
  getHeaderCellCapabilities,
  insertHeaderCol,
  insertHeaderRow,
  mergeHeaderCell,
  moveHeaderCell,
  splitHeaderCell,
  swapHeaderCells,
} from "./ops/header-ops";
import { isValidNumericInput, sanitizeTransientNumeric } from "./ops/numeric-input";
import type { InvoiceDocumentCapabilities, InvoiceDocumentValues } from "./types";
import styles from "./HeaderGridSection.module.css";

interface HeaderGridSectionProps {
  document: InvoiceDocument;
  values?: InvoiceDocumentValues;
  capabilities: InvoiceDocumentCapabilities;
  errorsByLocation: Map<string, DocumentError[]>;
  onChange: (next: InvoiceDocument) => void;
  onChangeValues?: (next: InvoiceDocumentValues) => void;
  onEditCell: (cell: HeaderCell) => void;
  onRequestDeleteHeaderRow: (rowIndex: number) => void;
  onRequestDeleteHeaderCol: (colIndex: number) => void;
  onNotify?: (msg: string) => void;
}

function sourceSummary(cell: HeaderCell, values?: InvoiceDocumentValues): { text: string; isPlaceholder: boolean } {
  const { source } = cell;
  switch (source.kind) {
    case "empty":
      return { text: "Empty", isPlaceholder: true };
    case "text":
      return { text: source.text || "Empty text", isPlaceholder: !source.text };
    case "input": {
      const val = values?.headerValues?.[cell.id] ?? source.defaultValue;
      return { text: val || `Input (${source.type})`, isPlaceholder: !val };
    }
    case "file": {
      const val = values?.headerValues?.[cell.id];
      return { text: val || `File.${source.field}`, isPlaceholder: !val };
    }
    case "client": {
      const val = values?.headerValues?.[cell.id];
      return { text: val || `Client.${source.field}`, isPlaceholder: !val };
    }
    case "invoice": {
      const val = values?.invoiceFields?.[source.field];
      return { text: val || `Invoice.${source.field}`, isPlaceholder: !val };
    }
  }
}

export function HeaderGridSection({
  document,
  values,
  capabilities,
  errorsByLocation,
  onChange,
  onChangeValues,
  onEditCell,
  onRequestDeleteHeaderRow,
  onRequestDeleteHeaderCol,
  onNotify,
}: HeaderGridSectionProps) {
  const [dragCellId, setDragCellId] = useState<TokenId | null>(null);
  const [overCellId, setOverCellId] = useState<TokenId | null>(null);

  const { header } = document;
  const cellsByPos = new Map<string, HeaderCell>();
  for (const c of header.cells) {
    cellsByPos.set(`${c.row}:${c.col}`, c);
  }

  const buildMenuItems = (cell: HeaderCell): DropdownMenuEntry[] => {
    const caps = getHeaderCellCapabilities(header, cell.id);
    const items: DropdownMenuEntry[] = [
      { id: "edit", label: "Edit source & label", onSelect: () => onEditCell(cell) },
      { id: "sep-move", type: "separator" },
      { id: "move-left", label: "Move left", disabled: !caps.canMoveLeft, onSelect: () => onChange(moveHeaderCell(document, cell.id, "left")) },
      { id: "move-right", label: "Move right", disabled: !caps.canMoveRight, onSelect: () => onChange(moveHeaderCell(document, cell.id, "right")) },
      { id: "move-up", label: "Move up", disabled: !caps.canMoveUp, onSelect: () => onChange(moveHeaderCell(document, cell.id, "up")) },
      { id: "move-down", label: "Move down", disabled: !caps.canMoveDown, onSelect: () => onChange(moveHeaderCell(document, cell.id, "down")) },
      { id: "sep-merge", type: "separator" },
      { id: "merge-right", label: "Merge right", disabled: !caps.canMergeRight, onSelect: () => onChange(mergeHeaderCell(document, cell.id, "right")) },
      { id: "merge-left", label: "Merge left", disabled: !caps.canMergeLeft, onSelect: () => onChange(mergeHeaderCell(document, cell.id, "left")) },
      { id: "merge-down", label: "Merge down", disabled: !caps.canMergeDown, onSelect: () => onChange(mergeHeaderCell(document, cell.id, "down")) },
      { id: "merge-up", label: "Merge up", disabled: !caps.canMergeUp, onSelect: () => onChange(mergeHeaderCell(document, cell.id, "up")) },
      { id: "split", label: "Split cell", disabled: !caps.canSplit, onSelect: () => onChange(splitHeaderCell(document, cell.id)) },
      { id: "sep-grid", type: "separator" },
      {
        id: "del-row",
        label: "Delete row",
        danger: true,
        disabled: !caps.canDeleteRow,
        onSelect: () => onRequestDeleteHeaderRow(cell.row),
      },
      {
        id: "del-col",
        label: "Delete column",
        danger: true,
        disabled: !caps.canDeleteCol,
        onSelect: () => onRequestDeleteHeaderCol(cell.col),
      },
      { id: "clear", label: "Clear cell", danger: true, onSelect: () => onChange(clearHeaderCell(document, cell.id)) },
    ];
    return items;
  };

  return (
    <section className={styles.headerCard} aria-label="Document header">
      <div className={styles.headerTop}>
        <div className={styles.headerTitleGroup}>
          <span className={styles.headerTitle}>Header grid</span>
          <Badge variant="neutral">
            {header.rows} × {header.cols}
          </Badge>
        </div>

        {capabilities.headerFields ? (
          <div className={styles.headerActions}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const res = insertHeaderRow(document, header.rows);
                if (res.error) onNotify?.(res.error);
                else onChange(res.document);
              }}
            >
              + Row
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const res = insertHeaderCol(document, header.cols);
                if (res.error) onNotify?.(res.error);
                else onChange(res.document);
              }}
            >
              + Column
            </Button>
          </div>
        ) : null}
      </div>

      <div className={styles.gridScroll}>
        <table className={styles.gridTable}>
          <tbody>
            {Array.from({ length: header.rows }, (_, r) => (
              <tr key={r}>
                {Array.from({ length: header.cols }, (_, c) => {
                  const cell = cellsByPos.get(`${r}:${c}`);
                  if (!cell) return null;
                  const cellErrors = errorsByLocation.get(`header:${cell.id}`);
                  const summary = sourceSummary(cell, values);
                  const canInputValue =
                    capabilities.values && cell.source.kind === "input" && Boolean(onChangeValues);

                  return (
                    <td
                      key={cell.id}
                      data-location={`header:${cell.id}`}
                      rowSpan={cell.rowspan}
                      colSpan={cell.colspan}
                      draggable={capabilities.headerFields}
                      onDragStart={() => setDragCellId(cell.id)}
                      onDragEnd={() => {
                        setDragCellId(null);
                        setOverCellId(null);
                      }}
                      onDragOver={(e) => {
                        if (!capabilities.headerFields || !dragCellId || dragCellId === cell.id) return;
                        e.preventDefault();
                        setOverCellId(cell.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragCellId && dragCellId !== cell.id) {
                          onChange(swapHeaderCells(document, dragCellId, cell.id));
                        }
                        setDragCellId(null);
                        setOverCellId(null);
                      }}
                      className={`${styles.gridCell} ${
                        overCellId === cell.id ? styles.gridCellDragOver : ""
                      } ${cellErrors?.length ? styles.gridCellError : ""}`.trim()}
                    >
                      <div className={styles.cellHeader}>
                        <span className={styles.cellLabel}>{cell.label || "Unlabeled"}</span>
                        {capabilities.headerFields ? (
                          <DropdownMenu
                            align="right"
                            trigger={
                              <Button
                                size="sm"
                                variant="ghost"
                                iconOnly
                                aria-label={`Header cell actions for ${cell.label || `${r + 1}:${c + 1}`}`}
                              >
                                <QrewIcon name="chevronDown" size={12} />
                              </Button>
                            }
                            items={buildMenuItems(cell)}
                          />
                        ) : null}
                      </div>

                      {canInputValue && cell.source.kind === "input" ? (
                        <Input
                          size="sm"
                          type={cell.source.type === "date" ? "date" : "text"}
                          inputMode={cell.source.type === "number" ? "decimal" : undefined}
                          value={values?.headerValues?.[cell.id] ?? cell.source.defaultValue}
                          aria-label={cell.label || "Header input"}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            if (cell.source.kind === "input" && cell.source.type === "number" && !isValidNumericInput(nextVal)) {
                              return;
                            }
                            onChangeValues?.({
                              ...values,
                              headerValues: {
                                ...(values?.headerValues ?? {}),
                                [cell.id]: nextVal,
                              },
                            });
                          }}
                          onBlur={() => {
                            const raw = values?.headerValues?.[cell.id];
                            if (raw === undefined || cell.source.kind !== "input" || cell.source.type !== "number") {
                              return;
                            }
                            const complete = sanitizeTransientNumeric(raw);
                            if (complete === raw) return;
                            onChangeValues?.({
                              ...values,
                              headerValues: { ...values?.headerValues, [cell.id]: complete },
                            });
                          }}
                        />
                      ) : (
                        <div className={summary.isPlaceholder ? styles.cellPlaceholder : styles.cellValue}>
                          {summary.text}
                        </div>
                      )}

                      {cell.source.kind === "input" && cell.source.type === "number" ? (
                        <div className={styles.cellMetaRow}>
                          <Badge variant="info">Numeric token</Badge>
                        </div>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
