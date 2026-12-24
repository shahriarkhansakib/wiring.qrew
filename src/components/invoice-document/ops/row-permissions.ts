import type { Row } from "@/lib/formula";
import { catalogItem } from "@/lib/invoice-catalog";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import type { EditHistoryControls, InvoiceDocumentCapabilities } from "../types";

/** Cell values: `values` is enough, except on a one-off row, which has its own key. */
export function canEditRowCells(row: Row, caps: InvoiceDocumentCapabilities): boolean {
  if (row.locked) return false;
  if (row.origin === "custom") return caps.oneOffRows;
  if (row.origin === "reserved") return caps.values || caps.rows || caps.reservedRows;
  return caps.values || caps.rows;
}

/** `rows` is the template builder; the other keys follow what Qrew asks for on an invoice. */
export function canDeleteRow(row: Row, caps: InvoiceDocumentCapabilities): boolean {
  if (caps.rows) return true;
  if (row.origin === "reserved") return caps.reservedRows;
  if (row.origin === "custom") return caps.oneOffRows;
  return caps.oneOffRows && !row.locked;
}

/**
 * Whether Qrew would take a deleted row back. Once the deletion is saved the row is a new one, so
 * bringing it back can need a key that deleting it did not: `rows.custom` for a reserved line
 * whose description was changed, `structure.formulas` for a line with its own formula.
 */
export function canRestoreRow(
  row: Row,
  document: InvoiceDocument,
  caps: InvoiceDocumentCapabilities,
): boolean {
  if (caps.rows) return true;
  if (catalogItem(row, document.reservedRows, document.columns)) return caps.reservedRows;
  return caps.oneOffRows && (row.formula === null || caps.formulas);
}

/** Deleting is final when the screen saves it at once and Qrew would refuse the row afterwards. */
export function isPermanentDelete(
  document: InvoiceDocument,
  rowId: string,
  caps: InvoiceDocumentCapabilities,
  history: EditHistoryControls | undefined,
): boolean {
  const row = document.sections.flatMap((s) => s.rows).find((r) => r.id === rowId);
  return Boolean(row && history?.rewriteDocument && !canRestoreRow(row, document, caps));
}
