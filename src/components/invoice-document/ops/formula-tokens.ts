import {
  dependencies,
  EXCHANGE_RATE_TOKEN,
  FUNCTION_NAMES,
  type ComputedDocument,
  type FunctionName,
  type TokenId,
  type TokenLabels,
} from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import type { FormulaTarget, InvoiceDocumentValues } from "../types";
import { expenseCategoryTokens, fileCellToken } from "./file-tokens";

export type TokenCategory =
  | "constant"
  | "header"
  | "column"
  | "row"
  | "section"
  | "grandTotal";

export interface FormulaTokenItem {
  id: TokenId;
  name: string;
  category: TokenCategory;
  subLabel: string;
  liveValue: string | null;
  sectionId?: TokenId;
}

export interface TokenSectionGroup {
  id: TokenId;
  title: string;
  subtotalValue: string | null;
  rows: FormulaTokenItem[];
  sectionTokens: FormulaTokenItem[];
}

export interface TokenPoolData {
  constants: FormulaTokenItem[];
  headerFields: FormulaTokenItem[];
  numberColumns: FormulaTokenItem[];
  sections: TokenSectionGroup[];
  grandTotal: FormulaTokenItem;
  allTokens: FormulaTokenItem[];
}

export interface FormulaFunctionMeta {
  name: FunctionName;
  insertText: string;
  signature: string;
  description: string;
}

const FUNCTION_SIGNATURES: Record<FunctionName, Omit<FormulaFunctionMeta, "name" | "insertText">> = {
  SUM: { signature: "SUM(a, b, ...)", description: "Add two or more numbers together" },
  MIN: { signature: "MIN(a, b, ...)", description: "Return the smallest number" },
  MAX: { signature: "MAX(a, b, ...)", description: "Return the largest number" },
  ROUND: { signature: "ROUND(value, decimals)", description: "Round half-up to decimal places" },
  IF: { signature: "IF(condition, then, else)", description: "Return then if true, else otherwise" },
};

export const FORMULA_FUNCTIONS: readonly FormulaFunctionMeta[] = FUNCTION_NAMES.map((name) => ({
  name,
  insertText: `${name}(`,
  ...FUNCTION_SIGNATURES[name],
}));

export function buildTokenPool(
  doc: InvoiceDocument,
  labels: TokenLabels,
  computed: ComputedDocument | null,
  values?: InvoiceDocumentValues,
  selectedTarget?: FormulaTarget | null,
): TokenPoolData {
  const computedHeaderById = new Map(
    (computed?.header.cells ?? []).map((cell) => [cell.id, cell.value]),
  );
  const computedSectionById = new Map(
    (computed?.sections ?? []).map((sec) => [sec.id, sec]),
  );

  const constants: FormulaTokenItem[] = doc.constants.map((c) => ({
    id: c.id,
    name: labels[c.id] ?? c.label,
    category: "constant",
    subLabel: "Constant",
    liveValue: c.value,
  }));

  const exchangeRateRaw = values?.invoiceFields?.exchange_rate?.trim();
  const headerFields: FormulaTokenItem[] = [
    {
      id: EXCHANGE_RATE_TOKEN,
      name: labels[EXCHANGE_RATE_TOKEN] ?? "Exchange Rate",
      category: "header",
      subLabel: "Invoice field",
      liveValue: exchangeRateRaw && exchangeRateRaw !== "" ? exchangeRateRaw : null,
    },
  ];

  for (const cell of doc.header.cells) {
    const fromFile = fileCellToken(cell, labels, values, computedHeaderById.get(cell.id) || null);
    if (fromFile) headerFields.push(fromFile);
    if (cell.source.kind === "input" && cell.source.type === "number") {
      const fallback =
        values?.headerValues?.[cell.id] ??
        (cell.source.defaultValue !== "" ? cell.source.defaultValue : null);
      const val = computedHeaderById.get(cell.id) ?? fallback;
      headerFields.push({
        id: cell.id,
        name: labels[cell.id] ?? (cell.label || "Header Field"),
        category: "header",
        subLabel: "Header field",
        liveValue: val !== undefined && val !== "" ? val : null,
      });
    }
  }

  headerFields.push(...expenseCategoryTokens(labels, values));

  const targetRowCells =
    selectedTarget?.kind === "row" && selectedTarget.sectionId !== null
      ? computedSectionById
          .get(selectedTarget.sectionId)
          ?.rows.find((r) => r.id === selectedTarget.rowId)?.cells
      : undefined;

  const numberColumns: FormulaTokenItem[] = doc.columns
    .filter((c) => c.type === "number")
    .map((c) => {
      const rowScoped = targetRowCells?.[c.id];
      const totalVal = computed?.columnTotals[c.id];
      const liveValue =
        rowScoped !== undefined && rowScoped !== ""
          ? rowScoped
          : totalVal !== undefined && totalVal !== ""
            ? totalVal
            : null;
      return {
        id: c.id,
        name: labels[c.id] ?? c.label,
        category: "column",
        subLabel: c.role === "amount" ? "Amount column" : "Number column",
        liveValue,
      };
    });

  const amountCol = doc.columns.find((c) => c.role === "amount") ?? null;

  const sections: TokenSectionGroup[] = doc.sections.map((sec, idx) => {
    const compSec = computedSectionById.get(sec.id);
    const compRowsById = new Map((compSec?.rows ?? []).map((r) => [r.id, r]));
    const compChargesById = new Map((compSec?.charges ?? []).map((ch) => [ch.id, ch]));

    const rows: FormulaTokenItem[] = sec.rows.map((row, rowIdx) => {
      const compRow = compRowsById.get(row.id);
      const amountVal = amountCol ? compRow?.cells[amountCol.id] : undefined;
      return {
        id: row.id,
        name: labels[row.id] ?? `Row ${rowIdx + 1}`,
        category: "row",
        subLabel: "Row amount",
        liveValue: amountVal !== undefined && amountVal !== "" ? amountVal : null,
        sectionId: sec.id,
      };
    });

    const sectionTokens: FormulaTokenItem[] = [
      {
        id: sec.baseId,
        name: labels[sec.baseId] ?? `${sec.title.trim() || `Section ${idx + 1}`} Base`,
        category: "section",
        subLabel: "Base",
        liveValue: compSec?.base ?? null,
        sectionId: sec.id,
      },
      ...sec.charges.map((ch) => ({
        id: ch.id,
        name: labels[ch.id] ?? (ch.label || "Charge"),
        category: "section" as const,
        subLabel: "Charge",
        liveValue: compChargesById.get(ch.id)?.amount ?? null,
        sectionId: sec.id,
      })),
      {
        id: sec.id,
        name: labels[sec.id] ?? `${sec.title.trim() || `Section ${idx + 1}`} Subtotal`,
        category: "section",
        subLabel: "Subtotal",
        liveValue: compSec?.subtotal.amount ?? null,
        sectionId: sec.id,
      },
    ];

    return {
      id: sec.id,
      title: sec.title.trim() || `Section ${idx + 1}`,
      subtotalValue: compSec?.subtotal.amount ?? null,
      rows,
      sectionTokens,
    };
  });

  const grandTotal: FormulaTokenItem = {
    id: doc.grandTotal.id,
    name: labels[doc.grandTotal.id] ?? (doc.grandTotal.label || "Grand Total"),
    category: "grandTotal",
    subLabel: "Grand Total",
    liveValue: computed?.grandTotal.amount ?? null,
  };

  const allTokens: FormulaTokenItem[] = [
    ...constants,
    ...headerFields,
    ...numberColumns,
    ...sections.flatMap((s) => [...s.rows, ...s.sectionTokens]),
    grandTotal,
  ];

  return {
    constants,
    headerFields,
    numberColumns,
    sections,
    grandTotal,
    allTokens,
  };
}

function addDepsFromFormula(targetDeps: Set<TokenId>, formula: string | null): void {
  if (!formula) return;
  const res = dependencies(formula);
  if (res.ok) {
    for (const id of res.value) targetDeps.add(id);
  }
}

/**
 * Dependency graph over document token ids: `nodeId -> Set<dependencyId>`.
 * Includes both explicit formula references and implicit structural dependencies
 * (section base -> rows/amount column, implicit subtotal -> base + charges,
 * implicit grand total -> section subtotals).
 */
export function buildDocumentDepGraph(doc: InvoiceDocument): Map<TokenId, Set<TokenId>> {
  const graph = new Map<TokenId, Set<TokenId>>();
  const ensure = (id: TokenId): Set<TokenId> => {
    let set = graph.get(id);
    if (!set) {
      set = new Set<TokenId>();
      graph.set(id, set);
    }
    return set;
  };

  const amountCol = doc.columns.find((c) => c.role === "amount") ?? null;

  for (const col of doc.columns) {
    const deps = ensure(col.id);
    addDepsFromFormula(deps, col.formula);
  }

  for (const sec of doc.sections) {
    const baseDeps = ensure(sec.baseId);
    if (amountCol) baseDeps.add(amountCol.id);

    for (const row of sec.rows) {
      baseDeps.add(row.id);
      const rowDeps = ensure(row.id);
      if (row.formula !== null) {
        addDepsFromFormula(rowDeps, row.formula);
      } else if (amountCol) {
        rowDeps.add(amountCol.id);
      }
    }

    for (const charge of sec.charges) {
      const chDeps = ensure(charge.id);
      addDepsFromFormula(chDeps, charge.formula);
    }

    const subDeps = ensure(sec.id);
    if (sec.subtotal.formula === null) {
      subDeps.add(sec.baseId);
      for (const ch of sec.charges) subDeps.add(ch.id);
    } else {
      addDepsFromFormula(subDeps, sec.subtotal.formula);
    }
  }

  for (const row of doc.reservedRows) {
    const rowDeps = ensure(row.id);
    if (row.formula !== null) {
      addDepsFromFormula(rowDeps, row.formula);
    } else if (amountCol) {
      rowDeps.add(amountCol.id);
    }
  }

  const grandDeps = ensure(doc.grandTotal.id);
  if (doc.grandTotal.formula === null) {
    for (const sec of doc.sections) grandDeps.add(sec.id);
  } else {
    addDepsFromFormula(grandDeps, doc.grandTotal.formula);
  }

  return graph;
}

export function getTargetTokenId(doc: InvoiceDocument, target: FormulaTarget): TokenId {
  switch (target.kind) {
    case "column":
      return target.columnId;
    case "row":
      return target.rowId;
    case "charge":
      return target.chargeId;
    case "subtotal":
      return target.sectionId;
    case "grandTotal":
      return doc.grandTotal.id;
  }
}

/**
 * Returns a map from candidate `TokenId` -> human-readable warning reason for any
 * token that would create a direct or indirect circular dependency if inserted
 * into `target`'s formula.
 */
export function getCyclicTokenReasons(
  doc: InvoiceDocument,
  target: FormulaTarget | null,
  labels: TokenLabels,
): Map<TokenId, string> {
  const reasons = new Map<TokenId, string>();
  if (!target) return reasons;

  const targetId = getTargetTokenId(doc, target);
  const targetName = labels[targetId] ?? targetId;
  reasons.set(targetId, "Cannot reference itself");

  const amountCol = doc.columns.find((c) => c.role === "amount") ?? null;
  if (target.kind === "row" && amountCol) {
    reasons.set(amountCol.id, "Cannot reference the Amount column inside a row amount formula");
  }

  const graph = buildDocumentDepGraph(doc);

  for (const candidateId of graph.keys()) {
    if (reasons.has(candidateId)) continue;

    // Iterative BFS from candidateId along dependency edges to see if targetId is reachable.
    const cameFrom = new Map<TokenId, TokenId>();
    const visited = new Set<TokenId>([candidateId]);
    const queue: TokenId[] = [candidateId];
    let found = false;

    for (let head = 0; head < queue.length && !found; head++) {
      const current = queue[head]!;
      const deps = graph.get(current);
      if (!deps) continue;
      for (const dep of deps) {
        if (dep === targetId) {
          cameFrom.set(targetId, current);
          found = true;
          break;
        }
        if (!visited.has(dep)) {
          visited.add(dep);
          cameFrom.set(dep, current);
          queue.push(dep);
        }
      }
    }

    if (found) {
      const chain: TokenId[] = [targetId];
      let cursor = targetId;
      while (cursor !== candidateId) {
        const prev = cameFrom.get(cursor);
        if (!prev) break;
        chain.push(prev);
        cursor = prev;
      }
      chain.reverse();
      const readable = [targetName, ...chain.map((id) => labels[id] ?? id)];
      reasons.set(candidateId, `Would create circular reference: ${readable.join(" -> ")}`);
    }
  }

  return reasons;
}
