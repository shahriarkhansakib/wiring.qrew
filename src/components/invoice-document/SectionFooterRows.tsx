"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import type { Column, ComputedSection, DocumentError, Section, TokenId } from "@/lib/formula";
import type { FormulaTarget, InvoiceDocumentCapabilities } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface SectionFooterRowsProps {
  section: Section;
  sectionIndex: number;
  computedSection: ComputedSection | undefined;
  columns: readonly Column[];
  amountColIndex: number;
  leadingColCount: number;
  capabilities: InvoiceDocumentCapabilities;
  selectedTarget: FormulaTarget | null;
  errorsByLocation: Map<string, DocumentError[]>;
  onSelectFormulaTarget: (target: FormulaTarget) => void;
  onUpdateChargeLabel: (sectionId: TokenId, chargeId: TokenId, label: string) => void;
  onDeleteCharge: (sectionId: TokenId, chargeId: TokenId) => void;
  onUpdateSubtotalLabel: (sectionId: TokenId, label: string) => void;
}

export function SectionFooterRows({
  section,
  sectionIndex,
  computedSection,
  columns,
  amountColIndex,
  leadingColCount,
  capabilities,
  selectedTarget,
  errorsByLocation,
  onSelectFormulaTarget,
  onUpdateChargeLabel,
  onDeleteCharge,
  onUpdateSubtotalLabel,
}: SectionFooterRowsProps) {
  const colCount = columns.length;
  const labelSpan = leadingColCount + Math.max(1, amountColIndex);
  const trailingSpan = Math.max(0, colCount - Math.max(1, amountColIndex) - 1);
  const subtotalErrors = errorsByLocation.get(`subtotal:${section.id}`);
  const baseErrors = errorsByLocation.get(`base:${section.id}`);
  const isSubtotalSelected =
    selectedTarget?.kind === "subtotal" && selectedTarget.sectionId === section.id;
  const baseLabel = `${section.title.trim() || `Section ${sectionIndex + 1}`} Base`;

  return (
    <>
      <tr className={styles.summaryRow}>
        <td colSpan={labelSpan} className={styles.alignRight}>
          {baseLabel}
        </td>
        <td className={`${styles.alignRight} ${styles.mono}`.trim()}>
          {computedSection?.base ?? "0"}
          {baseErrors?.map((err, i) => (
            <div key={i} className={styles.inlineErrorText}>
              {err.message}
            </div>
          ))}
        </td>
        {trailingSpan > 0 ? <td colSpan={trailingSpan} /> : null}
        <td />
      </tr>

      {section.charges.map((charge, idx) => {
        const computedCharge = computedSection?.charges[idx];
        const chargeErrs = errorsByLocation.get(`charge:${section.id}:${charge.id}`);
        const isChargeSelected =
          selectedTarget?.kind === "charge" &&
          selectedTarget.sectionId === section.id &&
          selectedTarget.chargeId === charge.id;

        return (
          <tr
            key={charge.id}
            data-location={`charge:${section.id}:${charge.id}`}
            className={styles.chargeRow}
          >
            <td colSpan={labelSpan} className={styles.alignRight}>
              {capabilities.sections && capabilities.formulas ? (
                <Input
                  size="sm"
                  value={charge.label}
                  aria-label="Charge label"
                  onChange={(e) => onUpdateChargeLabel(section.id, charge.id, e.target.value)}
                />
              ) : (
                charge.label
              )}
            </td>
            <td className={styles.alignRight}>
              <div className={styles.cellWrap}>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!capabilities.formulas}
                  className={`${styles.cellButton} ${isChargeSelected ? styles.cellSelected : ""} ${
                    chargeErrs?.length ? styles.cellError : ""
                  }`.trim()}
                  onClick={() =>
                    onSelectFormulaTarget({ kind: "charge", sectionId: section.id, chargeId: charge.id })
                  }
                >
                  <span className={styles.fxCue} aria-hidden="true">
                    fx
                  </span>
                  <span>{computedCharge?.amount ?? "0"}</span>
                </Button>
                {chargeErrs?.map((err, i) => (
                  <span key={i} className={styles.inlineErrorText}>
                    {err.message}
                  </span>
                ))}
              </div>
            </td>
            {trailingSpan > 0 ? <td colSpan={trailingSpan} /> : null}
            <td className={styles.alignRight}>
              {capabilities.sections && capabilities.formulas ? (
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  aria-label={`Delete charge ${charge.label}`}
                  onClick={() => onDeleteCharge(section.id, charge.id)}
                >
                  <QrewIcon name="trash" size={14} />
                </Button>
              ) : null}
            </td>
          </tr>
        );
      })}

      <tr className={styles.subtotalRow} data-location={`subtotal:${section.id}`}>
        <td colSpan={labelSpan} className={styles.alignRight}>
          {capabilities.sections ? (
            <Input
              size="sm"
              value={section.subtotal.label}
              aria-label="Subtotal label"
              onChange={(e) => onUpdateSubtotalLabel(section.id, e.target.value)}
            />
          ) : (
            section.subtotal.label
          )}
        </td>
        <td className={styles.alignRight}>
          <div className={styles.cellWrap}>
            <Button
              size="sm"
              variant="ghost"
              disabled={!capabilities.formulas}
              className={`${styles.cellButton} ${isSubtotalSelected ? styles.cellSelected : ""} ${
                subtotalErrors?.length ? styles.cellError : ""
              }`.trim()}
              onClick={() => onSelectFormulaTarget({ kind: "subtotal", sectionId: section.id })}
            >
              <span className={styles.fxCue} aria-hidden="true">
                fx
              </span>
              <span>{computedSection?.subtotal.amount ?? "0"}</span>
            </Button>
            {subtotalErrors?.map((err, i) => (
              <span key={i} className={styles.inlineErrorText}>
                {err.message}
              </span>
            ))}
          </div>
        </td>
        {trailingSpan > 0 ? <td colSpan={trailingSpan} /> : null}
        <td />
      </tr>
    </>
  );
}
