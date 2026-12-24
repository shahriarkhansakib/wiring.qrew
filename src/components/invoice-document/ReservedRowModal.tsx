"use client";

import React, { useState } from "react";
import { Alert, Button, Checkbox, Input, Modal, Select } from "@/components/ui";
import type { Column, Row, TokenId, TokenLabels } from "@/lib/formula";
import { commitDisplayFormula, displayFormula } from "./ops/formula-helpers";
import { isValidNumericInput, sanitizeTransientNumeric } from "./ops/numeric-input";
import styles from "./InvoiceDocumentEditor.module.css";

interface ReservedRowModalProps {
  open: boolean;
  row: Row | null;
  columns: readonly Column[];
  labels: TokenLabels;
  canEditFormulas: boolean;
  onClose: () => void;
  onSave: (draft: { cells: Record<TokenId, string>; formula: string | null; locked: boolean }) => void;
}

function ReservedRowForm({
  row,
  columns,
  labels,
  canEditFormulas,
  onClose,
  onSave,
}: Omit<ReservedRowModalProps, "open">) {
  const [cells, setCells] = useState<Record<TokenId, string>>(() => ({ ...(row?.cells ?? {}) }));
  const [locked, setLocked] = useState<boolean>(row?.locked ?? false);
  const initialFormula = row?.formula ? displayFormula(row.formula, labels) : null;
  const [formulaText, setFormulaText] = useState<string>(
    initialFormula?.ok ? initialFormula.value : (row?.formula ?? ""),
  );
  const [error, setError] = useState<string | null>(null);

  const editableColumns = columns.filter((c) => c.type !== "serial");

  const handleSave = () => {
    let parsedFormula: string | null = null;
    if (canEditFormulas && formulaText.trim()) {
      const res = commitDisplayFormula(formulaText, labels);
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      parsedFormula = res.value;
    } else if (!canEditFormulas) {
      parsedFormula = row?.formula ?? null;
    }

    const cleanedCells: Record<TokenId, string> = {};
    for (const col of editableColumns) {
      const val = cells[col.id];
      if (val !== undefined && val !== "") {
        cleanedCells[col.id] = val;
      }
    }

    onSave({ cells: cleanedCells, formula: parsedFormula, locked });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={row ? "Edit reserved row" : "New reserved row"}
      size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave}>
            {row ? "Save reserved row" : "Save to catalog"}
          </Button>
        </>
      }
    >
      <div className={styles.modalGrid}>
        {error ? (
          <div className={styles.modalFull}>
            <Alert variant="danger" title={error} />
          </div>
        ) : null}

        {editableColumns.map((col) => {
          const val = cells[col.id] ?? "";
          const isCalculated = col.formula !== null;
          const fieldLabel = isCalculated ? `${col.label} (calculated)` : col.label;

          if (col.type === "select") {
            return (
              <Select
                key={col.id}
                label={fieldLabel}
                size="sm"
                value={val}
                options={[
                  { value: "", label: "Select..." },
                  ...col.options.map((opt) => ({ value: opt, label: opt })),
                ]}
                onChange={(e) => setCells((prev) => ({ ...prev, [col.id]: e.target.value }))}
              />
            );
          }

          return (
            <Input
              key={col.id}
              label={fieldLabel}
              size="sm"
              type={col.type === "date" ? "date" : "text"}
              inputMode={col.type === "number" ? "decimal" : undefined}
              className={col.type === "number" ? styles.mono : undefined}
              placeholder={isCalculated ? "Calculated by column formula" : undefined}
              value={val}
              onChange={(e) => {
                const next = e.target.value;
                if (col.type === "number" && !isValidNumericInput(next)) return;
                setCells((prev) => ({ ...prev, [col.id]: next }));
              }}
              onBlur={() => {
                if (col.type !== "number") return;
                setCells((prev) => ({ ...prev, [col.id]: sanitizeTransientNumeric(prev[col.id] ?? "") }));
              }}
            />
          );
        })}

        {canEditFormulas ? (
          <div className={styles.modalFull}>
            <Input
              label="Row amount formula (optional)"
              size="sm"
              className={styles.formulaInput}
              value={formulaText}
              placeholder="e.g. [Qty] * [Unit Price]"
              onChange={(e) => setFormulaText(e.target.value)}
            />
          </div>
        ) : null}

        <div className={styles.modalFull}>
          <Checkbox
            label="Lock row when inserted"
            checked={locked}
            onChange={(e) => setLocked(e.target.checked)}
          />
        </div>
      </div>
    </Modal>
  );
}

export function ReservedRowModal({
  open,
  row,
  columns,
  labels,
  canEditFormulas,
  onClose,
  onSave,
}: ReservedRowModalProps) {
  if (!open) return null;
  return (
    <ReservedRowForm
      key={row?.id ?? "new-reserved-row"}
      row={row}
      columns={columns}
      labels={labels}
      canEditFormulas={canEditFormulas}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
