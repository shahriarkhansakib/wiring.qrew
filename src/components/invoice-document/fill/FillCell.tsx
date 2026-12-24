import React from "react";
import { Input, Select } from "@/components/ui";
import type { Column, DocumentError } from "@/lib/formula";
import { isValidNumericInput, sanitizeTransientNumeric } from "../ops/numeric-input";
import { reasonsOf } from "./formula-errors";
import { FILL_BOX } from "./next-empty-box";

interface FillCellProps {
  readonly column: Column;
  readonly value: string;
  /** The column and the line, for a screen reader. */
  readonly label: string;
  readonly errors?: readonly DocumentError[];
  readonly onChange: (value: string) => void;
}

const BOX = { [FILL_BOX]: "" };

/** One box of a line. */
export function FillCell({ column, value, label, errors, onChange }: FillCellProps) {
  const error = reasonsOf(errors).join(" ") || undefined;
  if (column.type === "select") {
    return (
      <Select
        {...BOX}
        size="sm"
        aria-label={label}
        value={value}
        error={error}
        options={[
          { value: "", label: "Select..." },
          ...column.options.map((option) => ({ value: option, label: option })),
        ]}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  const isNumber = column.type === "number";
  return (
    <Input
      {...BOX}
      size="sm"
      type={column.type === "date" ? "date" : "text"}
      inputMode={isNumber ? "decimal" : undefined}
      aria-label={label}
      value={value}
      error={error}
      onChange={(e) => {
        if (!isNumber || isValidNumericInput(e.target.value)) onChange(e.target.value);
      }}
      onBlur={() => {
        const complete = isNumber ? sanitizeTransientNumeric(value) : value;
        if (complete !== value) onChange(complete);
      }}
    />
  );
}
