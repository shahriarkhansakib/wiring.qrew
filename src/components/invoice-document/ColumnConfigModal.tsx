"use client";

import React, { useState } from "react";
import { Alert, Button, Checkbox, Input, Modal, Select } from "@/components/ui";
import type { Column, TokenLabels } from "@/lib/formula";
import { commitDisplayFormula, displayFormula } from "./ops/formula-helpers";
import styles from "./InvoiceDocumentEditor.module.css";

interface ColumnConfigModalProps {
  open: boolean;
  column: Column | null;
  labels: TokenLabels;
  onClose: () => void;
  onSave: (patch: Omit<Column, "id">) => void;
}

const COLUMN_TYPES = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "serial", label: "Serial (auto)" },
  { value: "date", label: "Date" },
  { value: "select", label: "Select (options)" },
];

const ALIGN_OPTIONS = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

function ColumnConfigForm({
  column,
  labels,
  onClose,
  onSave,
}: {
  column: Column | null;
  labels: TokenLabels;
  onClose: () => void;
  onSave: (patch: Omit<Column, "id">) => void;
}) {
  const [label, setLabel] = useState(column?.label ?? "");
  const [type, setType] = useState<Column["type"]>(column?.type ?? "number");
  const [align, setAlign] = useState<Column["align"]>(column?.align ?? "right");
  const [widthText, setWidthText] = useState(column?.width ? String(column.width) : "");
  const [optionsText, setOptionsText] = useState(column?.options.join(", ") ?? "");
  const [totaled, setTotaled] = useState(column?.totaled ?? false);
  const [isAmount, setIsAmount] = useState(column?.role === "amount");
  const [decimalsText, setDecimalsText] = useState(
    column?.decimals !== null && column?.decimals !== undefined ? String(column.decimals) : "",
  );
  const initialFormula = column?.formula ? displayFormula(column.formula, labels) : null;
  const [formulaText, setFormulaText] = useState(
    initialFormula?.ok ? initialFormula.value : (column?.formula ?? ""),
  );
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setError("Column name is required.");
      return;
    }
    const parsedWidth = widthText.trim() ? Number(widthText.trim()) : null;
    if (parsedWidth !== null && (!Number.isFinite(parsedWidth) || parsedWidth <= 0 || parsedWidth > 10_000)) {
      setError("Width must be between 1 and 10000.");
      return;
    }

    let parsedFormula: string | null = null;
    if (type === "number" && formulaText.trim()) {
      const res = commitDisplayFormula(formulaText, labels);
      if (!res.ok) {
        setError(res.error.message);
        return;
      }
      parsedFormula = res.value;
    }

    const parsedDecimals =
      type === "number" && !isAmount && decimalsText.trim() !== ""
        ? Number(decimalsText.trim())
        : null;
    if (
      parsedDecimals !== null &&
      (!Number.isInteger(parsedDecimals) || parsedDecimals < 0 || parsedDecimals > 6)
    ) {
      setError("Decimals must be a whole number from 0 to 6.");
      return;
    }

    const options =
      type === "select"
        ? optionsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    onSave({
      label: cleanLabel,
      type,
      role: type === "number" && isAmount ? "amount" : column?.role === "description" && type === "text" ? "description" : null,
      align,
      width: parsedWidth,
      options,
      formula: parsedFormula,
      totaled: type === "number" ? totaled : false,
      decimals: parsedDecimals,
    });
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={column ? `Configure "${column.label}"` : "Add column"}
      size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave}>
            {column ? "Save column" : "Add column"}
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

        <Input
          label="Label"
          size="sm"
          value={label}
          placeholder="e.g. Tax %, Qty, Rate"
          onChange={(e) => setLabel(e.target.value)}
        />
        <Select
          label="Type"
          size="sm"
          options={COLUMN_TYPES}
          value={type}
          onChange={(e) => {
            const next = e.target.value as Column["type"];
            setType(next);
            if (next !== "number") {
              setIsAmount(false);
              setTotaled(false);
            }
          }}
        />
        <Select
          label="Align"
          size="sm"
          options={ALIGN_OPTIONS}
          value={align}
          onChange={(e) => setAlign(e.target.value as Column["align"])}
        />
        <Input
          label="Width (px, optional)"
          size="sm"
          value={widthText}
          placeholder="Auto"
          onChange={(e) => setWidthText(e.target.value)}
        />

        {type === "select" ? (
          <div className={styles.modalFull}>
            <Input
              label="Options (comma-separated)"
              size="sm"
              value={optionsText}
              placeholder="Standard, Express, Priority"
              onChange={(e) => setOptionsText(e.target.value)}
            />
          </div>
        ) : null}

        {type === "number" ? (
          <>
            <div className={styles.modalFull}>
              <Input
                label="Column formula (optional)"
                size="sm"
                className={styles.formulaInput}
                value={formulaText}
                placeholder="e.g. [Qty] * [Unit Price]"
                onChange={(e) => setFormulaText(e.target.value)}
              />
            </div>
            <Input
              label="Decimals (0-6, blank = exact)"
              size="sm"
              disabled={isAmount}
              value={isAmount ? "" : decimalsText}
              placeholder={isAmount ? "Follows currency" : "Exact"}
              onChange={(e) => setDecimalsText(e.target.value)}
            />
            <div className={styles.cellWrap}>
              <Checkbox
                label="Show column total"
                checked={totaled}
                onChange={(e) => setTotaled(e.target.checked)}
              />
              <Checkbox
                label="Use as Amount column"
                checked={isAmount}
                disabled={column?.role === "amount"}
                onChange={(e) => setIsAmount(e.target.checked)}
              />
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
}

export function ColumnConfigModal({
  open,
  column,
  labels,
  onClose,
  onSave,
}: ColumnConfigModalProps) {
  if (!open) return null;
  return (
    <ColumnConfigForm
      key={column?.id ?? "new-column"}
      column={column}
      labels={labels}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
