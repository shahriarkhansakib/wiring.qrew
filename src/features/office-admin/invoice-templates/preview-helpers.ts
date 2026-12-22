import {
  isValidNumericInput,
  sanitizeTransientNumeric,
  type ClientFieldOption,
  type FileFieldOption,
} from "@/components/invoice-document";
import {
  CURRENCY_MINOR_UNITS,
  type ComputedInvoice,
  type InvoiceDocument,
} from "@/contracts";
import { computeDocument } from "@/lib/formula";
import { engineDocumentFor } from "@/lib/invoice-file-values";

export interface PreviewContext {
  currency: string;
  today: string;
  draftNumber?: string;
  clientFields?: readonly ClientFieldOption[];
  fileFields?: readonly FileFieldOption[];
  paymentTerms?: string | null;
  headerOverrides?: Readonly<Record<string, string>>;
  cellOverrides?: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

/** What a `file` cell and an `EXP_` token show before there is a file. */
export const SAMPLE_EXPENSE = "100";
const SAMPLE_FILE: Record<string, string> = {
  number: "FILE-0001",
  title: "Sample file",
  stage: "Sample stage",
  client_name: "Sample Client",
};

function sampleFileValue(field: string, fields: readonly FileFieldOption[]): string {
  if (Object.hasOwn(SAMPLE_FILE, field)) return SAMPLE_FILE[field]!;
  const known = fields.find((f) => f.key === field);
  return !known || known.numeric ? "0" : `Sample ${known.label}`;
}

export type PreviewResult = { ok: true; invoice: ComputedInvoice } | { ok: false; message: string };

/** Non-mutatively applies ephemeral preview cell overrides to editable (non-locked, non-calculated, non-serial) cells. */
export function applyPreviewOverrides(
  document: InvoiceDocument,
  cellOverrides?: Readonly<Record<string, Readonly<Record<string, string>>>>,
): InvoiceDocument {
  if (!cellOverrides) return document;
  const colById = new Map(document.columns.map((c) => [c.id, c]));
  let changed = false;

  const sections = document.sections.map((section) => {
    let secChanged = false;
    const rows = section.rows.map((row) => {
      if (row.locked) return row;
      const rowOverrides = cellOverrides[row.id];
      if (!rowOverrides) return row;
      let nextCells: Record<string, string> | null = null;
      for (const [colId, rawVal] of Object.entries(rowOverrides)) {
        const col = colById.get(colId);
        if (!col || col.type === "serial") continue;
        const isCalculated = col.formula !== null || (col.role === "amount" && row.formula !== null);
        if (isCalculated) continue;
        const sanitized =
          col.type === "number" ? sanitizeTransientNumeric(rawVal) : rawVal;
        if (!nextCells) nextCells = { ...row.cells };
        nextCells[colId] = sanitized;
      }
      if (!nextCells) return row;
      secChanged = true;
      changed = true;
      return { ...row, cells: nextCells };
    });
    return secChanged ? { ...section, rows } : section;
  });

  return changed ? { ...document, sections } : document;
}

/** The template as an invoice would print it, with sample values where an invoice fills them in. */
export function buildPreviewInvoice(
  document: InvoiceDocument,
  context: PreviewContext,
): PreviewResult {
  const headerValues: Record<string, string> = {};
  for (const cell of document.header.cells) {
    if (cell.source.kind === "file") {
      headerValues[cell.id] = sampleFileValue(cell.source.field, context.fileFields ?? []);
    } else if (cell.source.kind === "client") {
      const field = cell.source.field;
      const label = context.clientFields?.find((f) => f.key === field)?.label ?? field;
      headerValues[cell.id] = field === "name" ? "Sample Client" : `Sample ${label}`;
    } else if (cell.source.kind === "input" && context.headerOverrides && cell.id in context.headerOverrides) {
      const raw = context.headerOverrides[cell.id] ?? "";
      if (cell.source.type === "number") {
        if (!isValidNumericInput(raw)) continue;
        headerValues[cell.id] = sanitizeTransientNumeric(raw);
      } else {
        headerValues[cell.id] = raw;
      }
    }
  }
  const effectiveDoc = applyPreviewOverrides(document, context.cellOverrides);
  const result = computeDocument(engineDocumentFor(effectiveDoc, headerValues), {
    headerValues,
    resolveExpenseCategory: () => SAMPLE_EXPENSE,
    minorDigits: CURRENCY_MINOR_UNITS[context.currency as keyof typeof CURRENCY_MINOR_UNITS] ?? 2,
    invoiceFields: {
      number: context.draftNumber ?? "DRAFT-0001",
      issue_date: context.today,
      due_date: context.today,
      payment_terms: context.paymentTerms ?? "",
      exchange_rate: "1",
    },
  });
  if (!result.ok) return { ok: false, message: result.error.message };
  return {
    ok: true,
    invoice: {
      ...result.value,
      currency: context.currency,
      billedTo: "Sample Client",
      issueDate: context.today,
      dueDate: context.today,
      paymentTerms: context.paymentTerms ?? null,
      exchangeRate: null,
    },
  };
}
