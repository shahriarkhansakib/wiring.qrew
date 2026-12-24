/**
 * The template rows a formula may still name after they were removed from an invoice: they count
 * as 0 (Qrew#180). Qrew reads them from the template version; an editor only has the invoice.
 */
import type { InvoiceDto } from "@/contracts/qrew1/invoices";
import { EXCHANGE_RATE_TOKEN, type Column, type Row } from "@/lib/formula";
import {
  expenseTokens,
  referencedTokens,
  type InvoiceDocument,
} from "@/lib/invoice-file-values";

/** Row id to what a person calls the row; may be blank. */
export type TemplateRows = Readonly<Record<string, string>>;

/** The description of a row, else its first filled cell; may be blank. */
export function rowLabel(row: Row, columns: readonly Column[]): string {
  const cell = (id: string | undefined) => (id ? (row.cells[id] ?? "").trim() : "");
  return (
    cell(columns.find((column) => column.role === "description")?.id) ||
    cell(columns.find((column) => cell(column.id) !== "")?.id)
  );
}

/** Every section row of a template. The reserved rows are left out: formulas cannot name them. */
export function rowLabels(document: InvoiceDocument): Record<string, string> {
  return Object.fromEntries(
    document.sections.flatMap((s) => s.rows.map((r) => [r.id, rowLabel(r, document.columns)])),
  );
}

/** Ids that formulas name and the document does not hold. */
export function missingTokens(document: InvoiceDocument): string[] {
  const named = referencedTokens(document);
  const known = new Set<string>([
    EXCHANGE_RATE_TOKEN,
    document.grandTotal.id,
    ...expenseTokens(named),
    ...document.header.cells.map((cell) => cell.id),
    ...document.constants.map((constant) => constant.id),
    ...document.columns.map((column) => column.id),
    ...document.sections.flatMap((s) => [
      s.id,
      s.baseId,
      ...s.rows.map((row) => row.id),
      ...s.charges.map((charge) => charge.id),
    ]),
  ]);
  return [...named].filter((id) => !known.has(id));
}

/**
 * The template rows an invoice shows by itself: those it still has, and those already removed.
 * Qrew computes an invoice only when every id it lacks is a template row, so a computed one proves
 * that; such a row has no name here.
 */
export function templateRowsOf(invoice: Pick<InvoiceDto, "document" | "computed">): TemplateRows {
  const { document, computed } = invoice;
  const removed = computed ? missingTokens(document) : [];
  return Object.fromEntries([
    ...removed.map((id) => [id, ""]),
    ...document.sections.flatMap((s) =>
      s.rows
        .filter((row) => row.origin === "template")
        .map((row) => [row.id, rowLabel(row, document.columns)]),
    ),
  ]);
}
