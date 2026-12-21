import type { Row } from "@/lib/formula";
import type { InvoiceDocumentCapabilities } from "../types";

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
