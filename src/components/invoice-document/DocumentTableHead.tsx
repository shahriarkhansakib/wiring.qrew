"use client";

import React, { useRef, useState } from "react";
import { Badge, Button, DropdownMenu, QrewIcon, type DropdownMenuEntry } from "@/components/ui";
import type { Column, DocumentError, TokenId } from "@/lib/formula";
import { clampColumnWidth } from "./ops/column-width";
import type { FormulaTarget, InvoiceDocumentCapabilities } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface DocumentTableHeadProps {
  columns: readonly Column[];
  currency: string;
  capabilities: InvoiceDocumentCapabilities;
  errorsByLocation: Map<string, DocumentError[]>;
  alignClass: Record<Column["align"], string>;
  onSelectFormulaTarget: (target: FormulaTarget) => void;
  onEditColumn: (col: Column) => void;
  onResizeColumn: (colId: TokenId, width: number) => void;
  onReorderColumn: (colId: TokenId, toIndex: number) => void;
  onRequestDeleteColumn: (col: Column) => void;
}

export function DocumentTableHead({
  columns,
  currency,
  capabilities,
  errorsByLocation,
  alignClass,
  onSelectFormulaTarget,
  onEditColumn,
  onResizeColumn,
  onReorderColumn,
  onRequestDeleteColumn,
}: DocumentTableHeadProps) {
  const [resizingCol, setResizingCol] = useState<{ columnId: TokenId; width: number } | null>(null);
  const resizeWidthRef = useRef<number | null>(null);

  const startColumnResize = (e: React.PointerEvent<HTMLSpanElement>, col: Column) => {
    if (!capabilities.columns) return;
    e.preventDefault();
    e.stopPropagation();
    const th = e.currentTarget.closest("th");
    const startWidth = col.width ?? (th ? Math.round(th.getBoundingClientRect().width) : 140);
    const startX = e.clientX;
    const initialClamped = clampColumnWidth(startWidth);
    resizeWidthRef.current = initialClamped;
    setResizingCol({ columnId: col.id, width: initialClamped });

    const onPointerMove = (moveEvt: PointerEvent) => {
      const nextWidth = clampColumnWidth(startWidth + (moveEvt.clientX - startX));
      resizeWidthRef.current = nextWidth;
      setResizingCol({ columnId: col.id, width: nextWidth });
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      const finalWidth = resizeWidthRef.current;
      resizeWidthRef.current = null;
      setResizingCol(null);
      if (finalWidth !== null) {
        onResizeColumn(col.id, finalWidth);
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  return (
    <thead>
      <tr>
        {capabilities.arrange ? <th className={styles.thDragCell} aria-label="Reorder" /> : null}
        {columns.map((col, idx) => {
          const colErrors = errorsByLocation.get(`column:${col.id}`);
          const activeWidth = resizingCol?.columnId === col.id ? resizingCol.width : col.width;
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
              disabled: idx >= columns.length - 1,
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
                "--local-col-width": activeWidth ? `${activeWidth}px` : "auto",
              }}
              className={`${styles.thCell} ${alignClass[col.align]} ${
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
              {capabilities.columns ? (
                <span
                  className={styles.resizeHandle}
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={`Resize ${col.label} column`}
                  onPointerDown={(e) => startColumnResize(e, col)}
                  onClick={(e) => e.stopPropagation()}
                />
              ) : null}
            </th>
          );
        })}
        <th className={styles.thActionsCell}>Actions</th>
      </tr>
    </thead>
  );
}
