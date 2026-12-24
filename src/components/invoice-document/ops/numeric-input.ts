import type { InvoiceDocument } from "@/lib/invoice-file-values";

/**
 * Validates transient and completed numeric input strings.
 * Allows empty string, optional leading minus, digits, and at most one decimal point.
 */
export function isValidNumericInput(value: string): boolean {
  return value === "" || /^-?\d*\.?\d*$/.test(value);
}

/**
 * A half-typed number as the server and the engine accept it: `.5` is `0.5`, `12.` is `12`, and a
 * lone `-` or `.` is blank. Anything that is not a number comes back unchanged.
 */
export function sanitizeTransientNumeric(value: string): string {
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(value.trim());
  if (!match) return value;
  const [, sign = "", whole = "", fraction = ""] = match;
  if (!whole && !fraction) return "";
  return `${sign}${whole || "0"}${fraction ? `.${fraction}` : ""}`;
}

/** The document with every number cell complete; the same object when nothing was half-typed. */
export function completeDocumentNumbers(document: InvoiceDocument): InvoiceDocument {
  const numberColumns = document.columns.filter((c) => c.type === "number").map((c) => c.id);
  let changed = false;
  const complete = <T extends { cells: Record<string, string> }>(row: T): T => {
    const cells = { ...row.cells };
    let rowChanged = false;
    for (const id of numberColumns) {
      const raw = cells[id];
      if (raw === undefined) continue;
      const next = sanitizeTransientNumeric(raw);
      if (next === raw) continue;
      cells[id] = next;
      rowChanged = true;
    }
    if (!rowChanged) return row;
    changed = true;
    return { ...row, cells };
  };
  const sections = document.sections.map((s) => ({ ...s, rows: s.rows.map(complete) }));
  const reservedRows = document.reservedRows.map(complete);
  return changed ? { ...document, sections, reservedRows } : document;
}

/** Header values with every number input complete. */
export function completeHeaderNumbers<T extends Readonly<Record<string, string>>>(
  document: InvoiceDocument,
  values: T,
): Record<string, string> {
  const next: Record<string, string> = { ...values };
  for (const { id, source } of document.header.cells) {
    const raw = next[id];
    if (raw !== undefined && source.kind === "input" && source.type === "number") {
      next[id] = sanitizeTransientNumeric(raw);
    }
  }
  return next;
}
