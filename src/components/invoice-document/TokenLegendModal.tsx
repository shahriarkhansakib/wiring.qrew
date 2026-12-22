"use client";

import React from "react";
import { Button, Modal, QrewIcon } from "@/components/ui";
import styles from "./TokenSidebar.module.css";

interface TokenLegendModalProps {
  open: boolean;
  onClose: () => void;
}

const LEGEND_ITEMS = [
  {
    label: "Constants",
    dotClass: styles.dotConstant!,
    description: "Document-wide fixed numbers (e.g. VAT Rate, Discount). Editable inline.",
  },
  {
    label: "Header & Invoice Fields",
    dotClass: styles.dotHeader!,
    description: "Exchange Rate and numeric input fields from the document header.",
  },
  {
    label: "Number Columns",
    dotClass: styles.dotColumn!,
    description: "Row-scoped values in column/row formulas, or column totals elsewhere.",
  },
  {
    label: "Row Amounts",
    dotClass: styles.dotRow!,
    description: "Computed amount cell for each individual row inside a section.",
  },
  {
    label: "Section Base, Charges & Subtotal",
    dotClass: styles.dotSection!,
    description: "Section-level rollups: Base sum, custom Charges, and Subtotal.",
  },
  {
    label: "Grand Total",
    dotClass: styles.dotGrandTotal!,
    description: "Final document total across all sections.",
  },
] as const;

export function TokenLegendModal({ open, onClose }: TokenLegendModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Token Pool Legend"
      description="Color-coded token categories and formula reference rules."
      size="sm"
      footer={
        <Button size="sm" variant="primary" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <div className={styles.legendList}>
        {LEGEND_ITEMS.map((item) => (
          <div key={item.label} className={styles.legendItem}>
            <span className={`${styles.categoryDot} ${item.dotClass}`} aria-hidden="true" />
            <div className={styles.legendText}>
              <span className={styles.legendTitle}>{item.label}</span>
              <span className={styles.legendDesc}>{item.description}</span>
            </div>
          </div>
        ))}

        <div className={styles.legendItem}>
          <span className={styles.cyclicWarnIcon} aria-hidden="true">
            <QrewIcon name="alert" size={14} />
          </span>
          <div className={styles.legendText}>
            <span className={styles.legendTitle}>Circular dependency guard</span>
            <span className={styles.legendDesc}>
              Tokens dimmed with a strikethrough would create a cycle with the selected formula
              target and cannot be inserted.
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
}
