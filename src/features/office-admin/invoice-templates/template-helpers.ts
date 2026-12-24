import {
  READ_ONLY_CAPABILITIES,
  type InvoiceDocumentCapabilities,
} from "@/components/invoice-document";
import {
  CURRENCY_CODES,
  DEFAULT_INVOICE_NUMBERING,
  type InvoiceDocument,
  type InvoiceNumbering,
  type InvoiceProblemLocation,
} from "@/contracts";
import { currencyName } from "@/lib/money";
import { canonicalJson, sameData } from "@/lib/same-data";
export {
  applyPreviewOverrides,
  buildPreviewInvoice,
  type PreviewContext,
  type PreviewResult,
} from "./preview-helpers";

/** The `office.invoice_template.*` keys that change what the builder lets you edit. */
export interface TemplateEditKeys {
  layout: boolean;
  rows: boolean;
  reservedItems: boolean;
  headerFields: boolean;
}

/** Qrew checks each changed part of a saved draft against its own key. */
export function templateCapabilities(keys: TemplateEditKeys): InvoiceDocumentCapabilities {
  return {
    ...READ_ONLY_CAPABILITIES,
    headerFields: keys.headerFields,
    rows: keys.rows,
    formulas: keys.rows,
    values: keys.rows,
    arrange: keys.rows,
    reservedRows: keys.reservedItems,
    columns: keys.layout,
    sections: keys.layout,
    constants: keys.layout,
  };
}

/** A part of a template draft with its own permission key. */
export type DraftPart = keyof TemplateEditKeys;

type Row = InvoiceDocument["reservedRows"][number];

/** Rows without cells of removed columns or empty cells, keys in one order. */
function comparableRows(rows: readonly Row[], columnIds: ReadonlySet<string>) {
  return rows.map((row) => [
    row.id,
    row.origin,
    row.locked,
    row.formula,
    Object.entries(row.cells)
      .filter(([id, value]) => columnIds.has(id) && value !== "")
      .sort(([a], [b]) => a.localeCompare(b)),
  ]);
}

function sectionContents(document: InvoiceDocument, columnIds: ReadonlySet<string>) {
  return document.sections
    .filter((s) => s.rows.length > 0 || s.charges.length > 0 || s.subtotal.formula !== null)
    .map((s) => ({
      id: s.id,
      rows: comparableRows(s.rows, columnIds),
      charges: s.charges,
      subtotalFormula: s.subtotal.formula,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

function layoutOf(document: InvoiceDocument) {
  return {
    constants: document.constants,
    // A column's formula counts as rows, not layout.
    columns: document.columns.map((column) => ({ ...column, formula: null })),
    sections: document.sections.map((s) => [s.id, s.title, s.baseId, s.subtotal.label]),
    grandTotal: [document.grandTotal.id, document.grandTotal.label],
  };
}

/** Which keys a save of `after` over `before` needs. Mirrors Qrew's `changedDraftParts`. */
export function changedDraftParts(before: InvoiceDocument, after: InvoiceDocument): DraftPart[] {
  const columnIds = new Set(after.columns.map((c) => c.id));
  const parts: DraftPart[] = [];
  if (!sameData(before.header, after.header)) parts.push("headerFields");
  const oldFormulas = new Map(before.columns.map((c) => [c.id, c.formula]));
  if (
    !sameData(sectionContents(before, columnIds), sectionContents(after, columnIds)) ||
    after.columns.some((c) => c.formula !== (oldFormulas.get(c.id) ?? null)) ||
    before.grandTotal.formula !== after.grandTotal.formula
  ) {
    parts.push("rows");
  }
  if (
    !sameData(
      comparableRows(before.reservedRows, columnIds),
      comparableRows(after.reservedRows, columnIds),
    )
  ) {
    parts.push("reservedItems");
  }
  if (!sameData(layoutOf(before), layoutOf(after))) parts.push("layout");
  if (parts.length === 0 && !sameData(before, after)) {
    parts.push(sameData(before.reservedRows, after.reservedRows) ? "rows" : "reservedItems");
  }
  return parts;
}

const PART_NAMES: Record<DraftPart, string> = {
  headerFields: "the header table",
  rows: "rows, charges and formulas",
  reservedItems: "reserved rows",
  layout: "columns, sections, constants and the total",
};

/** What an edit would change that the person may not, in words; `null` when it is allowed. */
export function refusedChange(
  before: InvoiceDocument,
  after: InvoiceDocument,
  keys: TemplateEditKeys,
): string | null {
  const missing = changedDraftParts(before, after).filter((part) => !keys[part]);
  if (missing.length === 0) return null;
  return `That also changes ${missing.map((part) => PART_NAMES[part]).join(" and ")}, which your role cannot edit.`;
}

export interface TemplateChange {
  kind: "added" | "removed" | "changed";
  label: string;
}

interface Item {
  id: string;
  label: string;
  value: string;
}

function parts(document: InvoiceDocument): Record<string, Item[]> {
  const description = document.columns.find((c) => c.role === "description")?.id;
  const rowName = (cells: Record<string, string>) =>
    (description && cells[description]?.trim()) || "(no description)";
  return {
    "Header field": document.header.cells.map((c) => ({
      id: c.id,
      label: c.label,
      value: canonicalJson(c),
    })),
    Constant: document.constants.map((c) => ({ id: c.id, label: c.label, value: canonicalJson(c) })),
    Column: document.columns.map((c) => ({ id: c.id, label: c.label, value: canonicalJson(c) })),
    Section: document.sections.map((s) => ({
      id: s.id,
      label: s.title || "Untitled section",
      value: canonicalJson([s.title, s.subtotal]),
    })),
    Row: document.sections.flatMap((s) =>
      s.rows.map((r) => ({ id: r.id, label: rowName(r.cells), value: canonicalJson([s.id, r]) })),
    ),
    Charge: document.sections.flatMap((s) =>
      s.charges.map((c) => ({ id: c.id, label: c.label, value: canonicalJson(c) })),
    ),
    "Reserved row": document.reservedRows.map((r) => ({
      id: r.id,
      label: rowName(r.cells),
      value: canonicalJson(r),
    })),
    Total: [
      {
        id: document.grandTotal.id,
        label: document.grandTotal.label,
        value: canonicalJson(document.grandTotal),
      },
    ],
  };
}

/** What publishing `next` would change compared with the last published version. */
export function diffTemplateDocuments(
  previous: InvoiceDocument,
  next: InvoiceDocument,
): TemplateChange[] {
  const before = parts(previous);
  const after = parts(next);
  const changes: TemplateChange[] = [];
  for (const [name, items] of Object.entries(after)) {
    const old = new Map(before[name]?.map((item) => [item.id, item]));
    for (const item of items) {
      const was = old.get(item.id);
      if (!was) changes.push({ kind: "added", label: `${name}: ${item.label}` });
      else if (was.value !== item.value) {
        changes.push({ kind: "changed", label: `${name}: ${item.label}` });
      }
      old.delete(item.id);
    }
    for (const item of old.values()) {
      changes.push({ kind: "removed", label: `${name}: ${item.label}` });
    }
  }
  if (changes.length === 0 && !sameData(previous, next)) {
    changes.push({ kind: "changed", label: "Order or layout of the document" });
  }
  return changes;
}

/** Where a problem is, in words. */
export function describeProblemPlace(
  location: InvoiceProblemLocation,
  document: InvoiceDocument,
): string {
  const section = (id: string | null) =>
    document.sections.find((s) => s.id === id)?.title || "Untitled section";
  const column = (id: string) => document.columns.find((c) => c.id === id)?.label ?? "column";
  const rowNumber = (sectionId: string | null, rowId: string) => {
    const rows =
      sectionId === null
        ? document.reservedRows
        : (document.sections.find((s) => s.id === sectionId)?.rows ?? []);
    return rows.findIndex((r) => r.id === rowId) + 1;
  };
  switch (location.kind) {
    case "document":
      return "Document";
    case "header":
      return `Header: ${document.header.cells.find((c) => c.id === location.cellId)?.label ?? "field"}`;
    case "constant":
      return `Constant: ${document.constants.find((c) => c.id === location.constantId)?.label ?? ""}`;
    case "column":
      return `Column: ${column(location.columnId)}`;
    case "row":
    case "cell": {
      const where = location.sectionId === null ? "Reserved rows" : section(location.sectionId);
      const row = `${where}, row ${rowNumber(location.sectionId, location.rowId)}`;
      return location.kind === "cell" ? `${row}, ${column(location.columnId)}` : row;
    }
    case "charge": {
      const charge = document.sections
        .find((s) => s.id === location.sectionId)
        ?.charges.find((c) => c.id === location.chargeId);
      return `${section(location.sectionId)}, charge ${charge?.label ?? ""}`;
    }
    case "base":
    case "subtotal":
      return `${section(location.sectionId)}, subtotal`;
    case "grandTotal":
      return "Total";
  }
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi;

/** A server problem names things by id: put the names back, or say the item is gone. */
export function problemMessage(message: string, labels: Readonly<Record<string, string>>): string {
  return message.replace(UUID, (id) => labels[id] ?? "a deleted item");
}

/** The editor's `data-location` for a problem; `null` when it has no single place on screen. */
export function problemAnchor(location: InvoiceProblemLocation): string | null {
  switch (location.kind) {
    case "header":
      return `header:${location.cellId}`;
    case "column":
      return `column:${location.columnId}`;
    case "row":
    case "cell":
      return location.sectionId === null ? null : `row:${location.sectionId}:${location.rowId}`;
    case "charge":
      return `charge:${location.sectionId}:${location.chargeId}`;
    case "base":
    case "subtotal":
      return `subtotal:${location.sectionId}`;
    case "grandTotal":
      return "grandTotal";
    default:
      return null;
  }
}

export type NumberSeries = keyof InvoiceNumbering;

/** A blank format field means the default format. */
export function toNumberingRequest(numbering: InvoiceNumbering): InvoiceNumbering {
  const series = (name: NumberSeries) => ({
    format: numbering[name].format.trim() || DEFAULT_INVOICE_NUMBERING[name].format,
    resetPeriod: numbering[name].resetPeriod,
  });
  return { draft: series("draft"), issued: series("issued") };
}

/** A format conflict names no series: show it on what changed, or on both. */
export function conflictingSeries(
  saved: InvoiceNumbering,
  next: InvoiceNumbering,
): NumberSeries[] {
  const all: NumberSeries[] = ["draft", "issued"];
  const changed = all.filter((name) => saved[name].format !== next[name].format);
  return changed.length > 0 ? changed : all;
}

/** `details[].field` of a numbering 422, such as `issued.format`, per series. */
export function numberingDetailErrors(
  details: readonly { field?: string; message: string }[] | undefined,
): Partial<Record<NumberSeries, { format?: string; resetPeriod?: string }>> {
  const result: Partial<Record<NumberSeries, { format?: string; resetPeriod?: string }>> = {};
  for (const detail of details ?? []) {
    const [series, field] = (detail.field ?? "").split(".");
    if (series !== "draft" && series !== "issued") continue;
    if (field !== "format" && field !== "resetPeriod") continue;
    result[series] = { ...result[series], [field]: detail.message };
  }
  return result;
}

/** Every currency by code and name, the office's own first. */
export function templateCurrencyOptions(officeCurrency: string | null, officeWord: string) {
  const option = (code: string) => ({ value: code, label: `${code} — ${currencyName(code)}` });
  const rest = CURRENCY_CODES.filter((code) => code !== officeCurrency).map(option);
  if (!officeCurrency) return [{ value: "", label: `The ${officeWord}'s currency` }, ...rest];
  const own = option(officeCurrency);
  return [{ ...own, label: `${own.label} (${officeWord} currency)` }, ...rest];
}

export interface TemplateFieldErrors {
  name?: string;
  code?: string;
  description?: string;
  currency?: string;
  form?: string;
}

/** Server errors of create and rename, on the field they belong to. */
export function templateFieldErrors(error: {
  code: string;
  message: string;
  details?: readonly { field?: string; message: string }[];
}): TemplateFieldErrors {
  if (error.code === "TEMPLATE_CODE_TAKEN" || error.code === "INVOICE_NUMBER_FORMAT_CONFLICT") {
    return { code: error.message };
  }
  // Someone made its first invoice while the form was open.
  if (error.code === "TEMPLATE_HAS_INVOICES") return { currency: error.message };
  const result: TemplateFieldErrors = {};
  for (const detail of error.details ?? []) {
    if (
      detail.field === "name" ||
      detail.field === "code" ||
      detail.field === "description" ||
      detail.field === "currency"
    ) {
      result[detail.field] ??= detail.message;
    }
  }
  return Object.keys(result).length > 0 ? result : { form: error.message };
}

export const KIND_LABELS = { general: "General", file: "File", order: "Order" } as const;
