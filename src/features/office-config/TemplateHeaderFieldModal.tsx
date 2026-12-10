"use client";

import React, { useState } from "react";
import { Button, Input, Stack } from "@/components/ui";
import { sanitizeToken } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate } from "@/lib/types";
import {
  cloneTemplate,
  ensureHeaderGrid,
  getCleanFieldValue,
  syncGridToHeaderFields,
} from "./header-grid";
import styles from "./StudioModals.module.css";

interface AddHeaderFieldModalProps {
  template: InvoiceTemplate;
  targetRow?: number;
  targetCol?: number;
  onCancel: () => void;
  onAdd: (nextTemplate: InvoiceTemplate, label: string) => void;
}

export function AddHeaderFieldModalContent({
  template,
  targetRow,
  targetCol,
  onCancel,
  onAdd,
}: AddHeaderFieldModalProps) {
  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [value, setValue] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim();
    const cleanKey = sanitizeToken(key, "");
    if (!cleanLabel || !cleanKey) return;

    const cleanVal = getCleanFieldValue(value.trim());
    const next = cloneTemplate(template);
    const grid = ensureHeaderGrid(next);

    if (targetRow !== undefined && targetCol !== undefined) {
      const existingCell = grid.cells.find((c) => c.row === targetRow && c.col === targetCol);
      if (existingCell) {
        existingCell.empty = false;
        existingCell.key = cleanKey;
        existingCell.label = cleanLabel;
        existingCell.value = cleanVal;
      } else {
        grid.cells.push({
          id: `cell_${targetRow}_${targetCol}_${Date.now()}`,
          row: targetRow,
          col: targetCol,
          colspan: 1,
          rowspan: 1,
          empty: false,
          key: cleanKey,
          label: cleanLabel,
          value: cleanVal,
        });
      }
    } else {
      const emptyCell = grid.cells.find((c) => c.empty);
      if (emptyCell) {
        emptyCell.empty = false;
        emptyCell.key = cleanKey;
        emptyCell.label = cleanLabel;
        emptyCell.value = cleanVal;
      } else {
        const newRow = grid.rowsCount;
        grid.rowsCount += 1;
        grid.cells.push({
          id: `cell_${newRow}_0_${Date.now()}`,
          row: newRow,
          col: 0,
          colspan: 1,
          rowspan: 1,
          empty: false,
          key: cleanKey,
          label: cleanLabel,
          value: cleanVal,
        });
        for (let c = 1; c < grid.colsCount; c++) {
          grid.cells.push({
            id: `cell_${newRow}_${c}_${Date.now()}`,
            row: newRow,
            col: c,
            colspan: 1,
            rowspan: 1,
            empty: true,
            key: "",
            label: "",
            value: "",
          });
        }
      }
    }

    syncGridToHeaderFields(next);
    onAdd(next, cleanLabel);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Stack direction="vertical" gap="4">
          <Input
            id="modal-field-label"
            label="Field Label"
            required
            value={label}
            placeholder="e.g. Master's Name or LOA (Length Overall)"
            onChange={(e) => {
              const val = e.target.value;
              setLabel(val);
              if (!keyTouched) setKey(sanitizeToken(val, ""));
            }}
            autoFocus
          />

          <Input
            id="modal-field-key"
            label="Field Token Key"
            required
            className={styles.monoUpperInput}
            value={key}
            placeholder="e.g. LOA"
            hint="Used as a token variable in formulas (e.g. LOA)."
            onChange={(e) => {
              setKeyTouched(true);
              setKey(sanitizeToken(e.target.value, ""));
            }}
          />

          <Input
            id="modal-field-val"
            label="Initial Value"
            value={value}
            placeholder="—"
            onChange={(e) => setValue(e.target.value)}
          />
        </Stack>
      </div>

      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" id="btn-submit-modal-field">
          Add Field
        </Button>
      </div>
    </form>
  );
}
