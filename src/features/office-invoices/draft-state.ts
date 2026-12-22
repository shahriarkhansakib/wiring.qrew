import type { InvoiceDocumentValues } from "@/components/invoice-document";
import type { FileDto } from "@/contracts";
import type {
  ComputedInvoice,
  InvoiceDocument,
  InvoiceDto,
} from "@/contracts/qrew1/invoices";
import { computeDocument } from "@/lib/formula";
import { engineDocumentFor, fileFieldText } from "@/lib/invoice-file-values";
import { currencyExponent } from "@/lib/money";
import { invoiceNumber, type InvoiceDraft } from "./invoice-helpers";

/** What a save sends: blank text becomes "not set". */
export function toPayload(draft: InvoiceDraft): InvoiceDraft {
  const text = (value: string | null) => value?.trim() || null;
  return {
    ...draft,
    recipientName: text(draft.recipientName),
    dueDate: text(draft.dueDate),
    paymentTerms: text(draft.paymentTerms),
    exchangeRate: text(draft.exchangeRate),
  };
}

/**
 * Qrew decides each row's `origin` and `locked`. Takes only those from a saved document, and
 * returns the same object when nothing differs so the editor's undo history is kept.
 */
export function withServerRowFlags(local: InvoiceDocument, saved: InvoiceDocument): InvoiceDocument {
  const rows = new Map(saved.sections.flatMap((s) => s.rows.map((r) => [r.id, r] as const)));
  let changed = false;
  const sections = local.sections.map((section) => ({
    ...section,
    rows: section.rows.map((row) => {
      const server = rows.get(row.id);
      if (!server || (server.origin === row.origin && server.locked === row.locked)) return row;
      changed = true;
      return { ...row, origin: server.origin, locked: server.locked };
    }),
  }));
  return changed ? { ...local, sections } : local;
}

/**
 * Qrew tells a reserved row from a one-off one by matching the catalog, so an inserted row is
 * saved at once, before its values are edited.
 */
export function addsReservedRow(before: InvoiceDocument, after: InvoiceDocument): boolean {
  const known = new Set(before.sections.flatMap((s) => s.rows.map((r) => r.id)));
  return after.sections.some((s) => s.rows.some((r) => r.origin === "reserved" && !known.has(r.id)));
}

/**
 * Typed values plus what the server resolved for client and file cells. A draft that does not
 * compute, or a file cell not saved yet, takes the file's own value.
 */
export function resolvedHeaderValues(
  document: InvoiceDocument,
  typed: Readonly<Record<string, string>>,
  computed: ComputedInvoice | null,
  file?: FileDto,
): Record<string, string> {
  const values = { ...typed };
  for (const cell of document.header.cells) {
    const { source } = cell;
    if (source.kind !== "client" && source.kind !== "file") continue;
    const printed = computed?.header.cells.find((c) => c.id === cell.id)?.value;
    values[cell.id] = printed ?? (source.kind === "file" && file ? fromFile(file, source.field) : "");
  }
  return values;
}

function fromFile(file: FileDto, field: string): string {
  const builtIn: Record<string, string | null> = {
    number: file.displayNumber,
    title: file.title,
    stage: file.stageName,
    client_name: file.clientName,
  };
  return fileFieldText(Object.hasOwn(builtIn, field) ? builtIn[field] : file.fields[field]);
}

/** What the editor computes with: typed values, plus the values the server resolved. */
export function toEditorValues(
  draft: InvoiceDraft,
  saved: InvoiceDto,
  file?: FileDto,
): InvoiceDocumentValues {
  const headerValues = resolvedHeaderValues(draft.document, draft.headerValues, saved.computed, file);
  const expenses = saved.computed?.expenseValues ?? {};
  return {
    headerValues,
    resolveExpenseCategory: (id) => expenses[id],
    invoiceFields: {
      number: invoiceNumber(saved),
      issue_date: draft.issueDate ?? "",
      due_date: draft.dueDate ?? "",
      payment_terms: draft.paymentTerms ?? "",
      ...(draft.exchangeRate ? { exchange_rate: draft.exchangeRate } : {}),
    },
    minorDigits: currencyExponent(saved.currency),
    currency: saved.currency,
    kind: saved.kind,
  };
}

/** Only values typed on the invoice are stored; client and file cells follow their records. */
export function typedHeaderValues(
  document: InvoiceDocument,
  values: Readonly<Record<string, string>>,
): Record<string, string> {
  const inputs = new Set(
    document.header.cells.filter((c) => c.source.kind === "input").map((c) => c.id),
  );
  return Object.fromEntries(Object.entries(values).filter(([id]) => inputs.has(id)));
}

/**
 * The server's totals while it has every edit; otherwise the same engine run locally. `null`
 * while a formula error stops the computation.
 */
export function currentComputed(
  draft: InvoiceDraft,
  saved: InvoiceDto,
  hasUnsavedEdits: boolean,
): ComputedInvoice | null {
  if (!hasUnsavedEdits) return saved.computed;
  const values = toEditorValues(draft, saved);
  const result = computeDocument(engineDocumentFor(draft.document, values.headerValues), {
    headerValues: values.headerValues,
    resolveExpenseCategory: values.resolveExpenseCategory,
    invoiceFields: values.invoiceFields,
    minorDigits: currencyExponent(saved.currency),
  });
  if (!result.ok) return null;
  return {
    ...result.value,
    currency: saved.currency,
    billedTo: draft.recipientName ?? saved.billedTo,
    issueDate: draft.issueDate,
    dueDate: draft.dueDate,
    paymentTerms: draft.paymentTerms,
    exchangeRate: draft.exchangeRate,
  };
}
