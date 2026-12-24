import React from "react";
import { Input } from "@/components/ui";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { isValidNumericInput, sanitizeTransientNumeric } from "../ops/numeric-input";
import { FILL_BOX } from "./next-empty-box";
import styles from "./InvoiceDocumentFill.module.css";

interface FillHeaderProps {
  readonly document: InvoiceDocument;
  readonly headerValues: Readonly<Record<string, string>>;
  readonly onChange: (cellId: string, value: string) => void;
}

/** The header fields a person types. Client and file values fill themselves in. */
export function FillHeader({ document, headerValues, onChange }: FillHeaderProps) {
  const fields = document.header.cells
    .filter((cell) => cell.source.kind === "input")
    .sort((a, b) => a.row - b.row || a.col - b.col);
  if (fields.length === 0) return null;
  return (
    <section className={styles.panel} aria-label="Invoice details">
      <div className={styles.headerFields}>
        {fields.map((cell, index) => {
          if (cell.source.kind !== "input") return null;
          const { type, defaultValue } = cell.source;
          const value = headerValues[cell.id] ?? defaultValue;
          const box = { [FILL_BOX]: "" };
          return (
            <Input
              {...box}
              key={cell.id}
              label={cell.label.trim() || `Field ${index + 1}`}
              type={type === "date" ? "date" : "text"}
              inputMode={type === "number" ? "decimal" : undefined}
              value={value}
              onChange={(e) => {
                const typed = e.target.value;
                if (type !== "number" || isValidNumericInput(typed)) onChange(cell.id, typed);
              }}
              onBlur={() => {
                const complete = type === "number" ? sanitizeTransientNumeric(value) : value;
                if (complete !== value) onChange(cell.id, complete);
              }}
            />
          );
        })}
      </div>
    </section>
  );
}
