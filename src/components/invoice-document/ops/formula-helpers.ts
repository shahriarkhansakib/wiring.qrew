import {
  dependencies,
  EXCHANGE_RATE_TOKEN,
  parseDisplayFormula,
  renderFormula,
  type DocumentError,
  type DocumentLocation,
  type Result,
  type TokenId,
  type TokenLabels,
} from "@/lib/formula";
import {
  expenseTokens,
  isBuiltInFileField,
  referencedTokens,
  type InvoiceDocument,
} from "@/lib/invoice-file-values";
import type { ExpenseCategoryOption, FormulaTarget, FormulaUsage } from "../types";
import { updateCharge, updateColumn, updateGrandTotal, updateRowFormula, updateSection } from "./document-ops";

function uniqueName(used: Set<string>, raw: string, fallback: string): string {
  const base = raw.trim() || fallback;
  let candidate = base;
  let n = 2;
  while (used.has(candidate)) {
    candidate = `${base} (${n++})`;
  }
  used.add(candidate);
  return candidate;
}

export function buildTokenLabels(
  doc: InvoiceDocument,
  expenseCategories: readonly ExpenseCategoryOption[] = [],
): TokenLabels {
  const labels: Record<string, string> = {};
  const used = new Set<string>();

  labels[EXCHANGE_RATE_TOKEN] = uniqueName(used, "Exchange Rate", "Exchange Rate");

  for (const cell of doc.header.cells) {
    const { source } = cell;
    if (
      (source.kind === "input" && source.type === "number") ||
      (source.kind === "file" && !isBuiltInFileField(source.field))
    ) {
      labels[cell.id] = uniqueName(used, cell.label, `Header ${cell.row + 1}:${cell.col + 1}`);
    }
  }

  for (const constant of doc.constants) {
    labels[constant.id] = uniqueName(used, constant.label, "Constant");
  }

  for (const col of doc.columns) {
    labels[col.id] = uniqueName(used, col.label, "Column");
  }

  const descCol = doc.columns.find((c) => c.role === "description") ?? doc.columns.find((c) => c.type === "text");
  let rowIndex = 1;
  for (const sec of doc.sections) {
    const secName = sec.title.trim() || "Section";
    labels[sec.baseId] = uniqueName(used, `${secName} Base`, "Section Base");
    labels[sec.id] = uniqueName(used, `${secName} Subtotal`, "Section Subtotal");
    for (const charge of sec.charges) {
      labels[charge.id] = uniqueName(used, charge.label, "Charge");
    }
    for (const row of sec.rows) {
      const desc = descCol ? (row.cells[descCol.id] ?? "").trim() : "";
      labels[row.id] = uniqueName(used, desc, `Row ${rowIndex}`);
      rowIndex += 1;
    }
  }

  for (const row of doc.reservedRows) {
    const desc = descCol ? (row.cells[descCol.id] ?? "").trim() : "";
    labels[row.id] = uniqueName(used, desc ? `Reserved: ${desc}` : "", `Reserved Row ${rowIndex++}`);
  }

  labels[doc.grandTotal.id] = uniqueName(used, doc.grandTotal.label, "Grand Total");

  for (const { token, name } of expenseCategories) {
    labels[`EXP_${token}`] = uniqueName(used, name, `EXP_${token}`);
  }
  // A formula may name a category the person cannot list, or one archived since.
  for (const id of expenseTokens(referencedTokens(doc, { reserved: true }))) {
    labels[id] ??= uniqueName(used, id, id);
  }
  return labels;
}

export function displayFormula(formula: string | null, labels: TokenLabels): Result<string> {
  if (formula === null) return { ok: true, value: "" };
  return renderFormula(formula, labels);
}

export function commitDisplayFormula(text: string, labels: TokenLabels): Result<string | null> {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: true, value: null };
  const stripped = trimmed.startsWith("=") ? trimmed.slice(1).trim() : trimmed;
  if (stripped === "") return { ok: true, value: null };
  return parseDisplayFormula(stripped, labels);
}

export function findFormulaUsages(
  doc: InvoiceDocument,
  targetIds: readonly TokenId[],
): FormulaUsage[] {
  const needle = new Set(targetIds);
  if (needle.size === 0) return [];
  const usages: FormulaUsage[] = [];

  const check = (formula: string | null, target: FormulaTarget, label: string) => {
    if (!formula) return;
    const depsRes = dependencies(formula);
    if (depsRes.ok && depsRes.value.some((id) => needle.has(id))) {
      usages.push({ target, label, formula });
    }
  };

  for (const col of doc.columns) {
    check(col.formula, { kind: "column", columnId: col.id }, `Column "${col.label || "Untitled"}"`);
  }
  for (const sec of doc.sections) {
    const secLabel = sec.title || "Section";
    sec.rows.forEach((row, idx) => {
      check(row.formula, { kind: "row", sectionId: sec.id, rowId: row.id }, `${secLabel} → Row ${idx + 1}`);
    });
    for (const charge of sec.charges) {
      check(charge.formula, { kind: "charge", sectionId: sec.id, chargeId: charge.id }, `${secLabel} → ${charge.label || "Charge"}`);
    }
    check(sec.subtotal.formula, { kind: "subtotal", sectionId: sec.id }, `${secLabel} Subtotal`);
  }
  for (const row of doc.reservedRows) {
    check(row.formula, { kind: "row", sectionId: null, rowId: row.id }, "Reserved Row");
  }
  check(doc.grandTotal.formula, { kind: "grandTotal" }, doc.grandTotal.label || "Grand Total");
  return usages;
}

export function formatDocumentError(error: DocumentError, labels: TokenLabels): string {
  if (error.code === "CYCLE" && error.path && error.path.length > 0) {
    const names = error.path.map((id) => labels[id] ?? id);
    return `Circular reference: ${names.join(" -> ")}`;
  }
  if (error.code === "UNKNOWN_TOKEN" && error.tokenId) {
    const label = labels[error.tokenId];
    return label ? `Unknown reference '${label}'` : "Formula references a missing or deleted item.";
  }
  if (error.code === "DIVISION_BY_ZERO") {
    return "Division by zero.";
  }
  return error.message;
}

export function locationKey(location: DocumentLocation): string {
  switch (location.kind) {
    case "document":
      return "document";
    case "header":
      return `header:${location.cellId}`;
    case "constant":
      return `constant:${location.constantId}`;
    case "column":
      return `column:${location.columnId}`;
    case "row":
      return `row:${location.sectionId ?? "reserved"}:${location.rowId}`;
    case "cell":
      return `cell:${location.sectionId ?? "reserved"}:${location.rowId}:${location.columnId}`;
    case "charge":
      return `charge:${location.sectionId}:${location.chargeId}`;
    case "base":
      return `base:${location.sectionId}`;
    case "subtotal":
      return `subtotal:${location.sectionId}`;
    case "grandTotal":
      return "grandTotal";
  }
}

export function indexErrorsByLocation(
  errors: readonly DocumentError[],
): Map<string, DocumentError[]> {
  const map = new Map<string, DocumentError[]>();
  for (const err of errors) {
    const key = locationKey(err.location);
    const list = map.get(key);
    if (list) list.push(err);
    else map.set(key, [err]);
  }
  return map;
}

export function getTargetFormula(doc: InvoiceDocument, target: FormulaTarget): string | null {
  switch (target.kind) {
    case "column":
      return doc.columns.find((c) => c.id === target.columnId)?.formula ?? null;
    case "row": {
      const list =
        target.sectionId === null
          ? doc.reservedRows
          : doc.sections.find((s) => s.id === target.sectionId)?.rows ?? [];
      return list.find((r) => r.id === target.rowId)?.formula ?? null;
    }
    case "charge":
      return (
        doc.sections
          .find((s) => s.id === target.sectionId)
          ?.charges.find((c) => c.id === target.chargeId)?.formula ?? null
      );
    case "subtotal":
      return doc.sections.find((s) => s.id === target.sectionId)?.subtotal.formula ?? null;
    case "grandTotal":
      return doc.grandTotal.formula;
  }
}

export function setTargetFormula(
  doc: InvoiceDocument,
  target: FormulaTarget,
  formula: string | null,
): InvoiceDocument {
  switch (target.kind) {
    case "column":
      return updateColumn(doc, target.columnId, { formula });
    case "row":
      return updateRowFormula(doc, target.sectionId, target.rowId, formula);
    case "charge":
      return updateCharge(doc, target.sectionId, target.chargeId, { formula: formula ?? "0" });
    case "subtotal":
      return updateSection(doc, target.sectionId, { subtotalFormula: formula });
    case "grandTotal":
      return updateGrandTotal(doc, { formula });
  }
}

export function getTargetLabel(doc: InvoiceDocument, target: FormulaTarget, labels: TokenLabels): string {
  switch (target.kind) {
    case "column":
      return `Column: ${labels[target.columnId] ?? "Column"}`;
    case "row":
      return `Row: ${labels[target.rowId] ?? "Row"}`;
    case "charge":
      return `Charge: ${labels[target.chargeId] ?? "Charge"}`;
    case "subtotal":
      return labels[target.sectionId] ?? "Section Subtotal";
    case "grandTotal":
      return labels[doc.grandTotal.id] ?? (doc.grandTotal.label || "Grand Total");
  }
}
