"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import { formatCurrency } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate, PremadeDeliverable, TemplateCharge, TemplateRow } from "@/lib/types";
import { cloneTemplate, getCleanFieldValue } from "./header-grid";
import type { SelectedCell } from "./useInvoiceTemplateStudio";
import styles from "./InvoiceTemplates.module.css";

interface InvoiceStudioDeliverableRowProps {
  template: InvoiceTemplate;
  sectionId: string;
  row: TemplateRow;
  sl: number;
  val: number;
  isSelected: boolean;
  isBeingDragged: boolean;
  isDropTarget: boolean;
  draggedPremade: PremadeDeliverable | null;
  onChangeTemplate: (next: InvoiceTemplate) => void;
  onSelectCell: (next: SelectedCell) => void;
  onRenameToken: (sectionId: string, rowId: string, currentToken: string) => void;
  onOpenFormulaModal: (target: SelectedCell, tokenLabel: string, currentEquation: string) => void;
  onInsertPremadeItem: (item: PremadeDeliverable, targetSectionId: string) => void;
  onMoveRowAcrossSections: (targetSectionId: string, targetRowId: string) => void;
  onSetDraggedRow: (row: { rowId: string; sectionId: string } | null) => void;
  onSetDraggedPremade: (item: PremadeDeliverable | null) => void;
  onSetDropTargetRowId: (id: string | null) => void;
  onNotify: (message: string) => void;
}

export function InvoiceStudioDeliverableRow({
  template,
  sectionId,
  row,
  sl,
  val,
  isSelected,
  isBeingDragged,
  isDropTarget,
  draggedPremade,
  onChangeTemplate,
  onSelectCell,
  onRenameToken,
  onOpenFormulaModal,
  onInsertPremadeItem,
  onMoveRowAcrossSections,
  onSetDraggedRow,
  onSetDraggedPremade,
  onSetDropTargetRowId,
  onNotify,
}: InvoiceStudioDeliverableRowProps) {
  const isEditable = row.editable === "EDITABLE" || row.editable === "editable";

  return (
    <tr
      className={[
        styles.sheetRow,
        isSelected ? styles.rowSelected : "",
        isBeingDragged ? styles.sheetRowDragging : "",
        isDropTarget ? styles.dropTargetActive : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDropTarget) onSetDropTargetRowId(row.id);
      }}
      onDragLeave={() => {
        if (isDropTarget) onSetDropTargetRowId(null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        onSetDropTargetRowId(null);
        if (draggedPremade) {
          onInsertPremadeItem(draggedPremade, sectionId);
          onSetDraggedPremade(null);
          return;
        }
        onMoveRowAcrossSections(sectionId, row.id);
        onSetDraggedRow(null);
      }}
    >
      <td className={styles.colToken}>
        <Button
          size="sm"
          variant="ghost"
          className={styles.tokenBadgeBtn}
          title="Click to rename token variable"
          onClick={() => onRenameToken(sectionId, row.id, row.token)}
        >
          {row.token}
        </Button>
      </td>
      <td className={styles.cellSl}>{sl}</td>
      <td className={styles.cellItem}>
        <div className={styles.itemNameWrap}>
          <span
            className={styles.dragHandle}
            draggable
            title="Drag to reorder row"
            onDragStart={(e) => {
              onSetDraggedRow({ rowId: row.id, sectionId });
              e.dataTransfer.setData("text/plain", row.id);
            }}
            onDragEnd={() => {
              onSetDraggedRow(null);
              onSetDropTargetRowId(null);
            }}
          >
            &#x22EE;&#x22EE;
          </span>
          <Input
            size="sm"
            containerClassName={styles.rowNameField}
            className={styles.rowNameInput}
            value={row.name}
            placeholder="Item / deliverable description"
            aria-label="Deliverable name"
            onFocus={(e) => {
              const v = e.target.value.trim();
              if (v === "—" || v === "-" || v === "–") {
                const next = cloneTemplate(template);
                const targetRow = next.sections
                  .find((s) => s.id === sectionId)
                  ?.rows.find((r) => r.id === row.id);
                if (targetRow) targetRow.name = "";
                onChangeTemplate(next);
              }
            }}
            onChange={(e) => {
              const next = cloneTemplate(template);
              const targetRow = next.sections
                .find((s) => s.id === sectionId)
                ?.rows.find((r) => r.id === row.id);
              if (targetRow) targetRow.name = e.target.value;
              onChangeTemplate(next);
            }}
            onBlur={(e) => {
              const clean = getCleanFieldValue(e.target.value.trim());
              const next = cloneTemplate(template);
              const targetRow = next.sections
                .find((s) => s.id === sectionId)
                ?.rows.find((r) => r.id === row.id);
              if (targetRow) targetRow.name = clean;
              onChangeTemplate(next);
            }}
          />
        </div>
      </td>
      <td className={styles.cellType}>
        <Button
          size="sm"
          variant="ghost"
          className={`${styles.typeToggleBtn} ${
            isEditable ? styles.typeEditable : styles.typeFixed
          }`}
          title="Click to toggle: Editable by billing clerk vs Fixed formula"
          onClick={(e) => {
            e.stopPropagation();
            const next = cloneTemplate(template);
            const targetRow = next.sections
              .find((s) => s.id === sectionId)
              ?.rows.find((r) => r.id === row.id);
            if (!targetRow) return;
            const nextEditable = !isEditable;
            targetRow.editable = nextEditable ? "EDITABLE" : "FIXED";
            onChangeTemplate(next);
            onNotify(
              `Row "${targetRow.name}" set to ${nextEditable ? "Editable" : "Not Editable"}.`
            );
          }}
        >
          {isEditable ? "EDITABLE" : "NOT EDITABLE"}
        </Button>
      </td>
      <td
        className={`${styles.cellValue} ${isSelected ? styles.cellSelected : ""}`.trim()}
        onClick={() => onSelectCell({ type: "row", sectionId, rowId: row.id })}
        onDoubleClick={() =>
          onOpenFormulaModal(
            { type: "row", sectionId, rowId: row.id },
            row.token,
            row.equation || "0"
          )
        }
      >
        {formatCurrency(val)}
      </td>
      <td className={styles.cellActions}>
        <Button
          size="sm"
          variant="ghost"
          iconOnly
          title="Delete row"
          aria-label={`Delete row ${row.name}`}
          onClick={(e) => {
            e.stopPropagation();
            const next = cloneTemplate(template);
            const targetSec = next.sections.find((s) => s.id === sectionId);
            if (targetSec) {
              targetSec.rows = (targetSec.rows || []).filter((r) => r.id !== row.id);
              if (targetSec.subtotal) {
                targetSec.subtotal.equation =
                  targetSec.rows.length > 0
                    ? `= ${targetSec.rows.map((r) => r.token).join(" + ")}`
                    : "= 0";
              }
            }
            onChangeTemplate(next);
          }}
        >
          <QrewIcon name="close" size={14} />
        </Button>
      </td>
    </tr>
  );
}

interface InvoiceStudioChargeRowProps {
  template: InvoiceTemplate;
  sectionId: string;
  charge: TemplateCharge;
  val: number;
  isSelected: boolean;
  onChangeTemplate: (next: InvoiceTemplate) => void;
  onSelectCell: (next: SelectedCell) => void;
  onOpenFormulaModal: (target: SelectedCell, tokenLabel: string, currentEquation: string) => void;
}

export function InvoiceStudioChargeRow({
  template,
  sectionId,
  charge,
  val,
  isSelected,
  onChangeTemplate,
  onSelectCell,
  onOpenFormulaModal,
}: InvoiceStudioChargeRowProps) {
  return (
    <tr className={`${styles.chargeRow} ${isSelected ? styles.rowSelected : ""}`.trim()}>
      <td className={styles.colToken}>
        <span className={styles.tokenBadgeStatic}>{charge.token}</span>
      </td>
      <td className={styles.cellSl} />
      <td className={styles.chargeNameCell}>{charge.name}</td>
      <td className={styles.cellType}>
        <span className={styles.typeFixed}>NOT EDITABLE</span>
      </td>
      <td
        className={`${styles.cellValue} ${isSelected ? styles.cellSelected : ""}`.trim()}
        onClick={() => onSelectCell({ type: "charge", sectionId, chargeId: charge.id })}
        onDoubleClick={() =>
          onOpenFormulaModal(
            { type: "charge", sectionId, chargeId: charge.id },
            charge.token,
            charge.equation || "0"
          )
        }
      >
        {val > 0 ? formatCurrency(val) : "—"}
      </td>
      <td className={styles.cellActions}>
        <Button
          size="sm"
          variant="ghost"
          iconOnly
          title="Delete charge"
          aria-label={`Delete charge ${charge.name}`}
          onClick={(e) => {
            e.stopPropagation();
            const next = cloneTemplate(template);
            const targetSec = next.sections.find((s) => s.id === sectionId);
            if (targetSec) {
              targetSec.charges = (targetSec.charges || []).filter((c) => c.id !== charge.id);
            }
            onChangeTemplate(next);
          }}
        >
          <QrewIcon name="close" size={14} />
        </Button>
      </td>
    </tr>
  );
}
