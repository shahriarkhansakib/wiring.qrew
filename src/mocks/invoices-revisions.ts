import type {
  ComputedInvoice,
  InvoiceDifference,
  InvoiceDocument,
  InvoiceDocumentType,
  InvoiceHeaderValues,
  InvoiceProblem,
  PreviewInvoiceRevisionRequest,
} from "@/contracts/qrew1/invoices";
import { errorResponse } from "./http";
import { getFinancesOfficeState } from "./finances-state";
import { getInvoicesState, type InvoiceContext, type StoredInvoice } from "./invoices-state";
import type { MockInvoiceTemplate } from "./invoice-template-state";
import { nowIso } from "./office-state";
import { uuidV7 } from "@/lib/uuid-v7";

export interface FrozenValues {
  readonly billedTo: string | null;
  /** Header cell id to the printed value of a `client` or `file` cell. */
  readonly cells: Readonly<Record<string, string>>;
  /** `EXP_<TOKEN>` to the total the formulas read. */
  readonly expenses: Readonly<Record<string, string>>;
}

/**
 * Mirrors Qrew's `domain/compute.ts` `frozenValues`: keeps the printed `billedTo`, expense
 * totals, and `client` and `file` header cells that still point to the same field.
 */
export function frozenValues(
  stored: InvoiceDocument,
  next: InvoiceDocument,
  printed: ComputedInvoice,
): FrozenValues {
  const fieldOf = (doc: InvoiceDocument) =>
    new Map(
      doc.header.cells.flatMap((cell) =>
        cell.source.kind === "client" || cell.source.kind === "file"
          ? [[cell.id, `${cell.source.kind}:${cell.source.field}`] as const]
          : [],
      ),
    );
  const before = fieldOf(stored);
  const after = fieldOf(next);
  return {
    billedTo: printed.billedTo,
    cells: Object.fromEntries(
      printed.header.cells
        .filter((cell) => before.has(cell.id) && before.get(cell.id) === after.get(cell.id))
        .map((cell) => [cell.id, cell.value]),
    ),
    expenses: printed.officeExpenseValues ?? printed.expenseValues ?? {},
  };
}

export function assertDueDateResponse(
  issueDate: string | null,
  dueDate: string | null,
): Response | null {
  if (issueDate && dueDate && dueDate < issueDate) {
    return errorResponse(422, "VALIDATION_ERROR", "Request validation failed", [
      { field: "dueDate", message: "The due date cannot be before the issue date" },
    ]);
  }
  return null;
}

export function formulaErrorResponse(problems: readonly InvoiceProblem[]): Response {
  return errorResponse(
    422,
    "INVOICE_FORMULA_ERROR",
    "Fix the formula errors first",
    problems.map(({ code, message, location }) => ({
      field: Object.values(location).join("."),
      message,
      code,
    })),
  );
}

export function negativeTotalResponse(): Response {
  return errorResponse(
    422,
    "INVOICE_NEGATIVE_TOTAL",
    "An invoice with a negative total cannot be issued",
  );
}

export interface RevisionSide {
  readonly document: InvoiceDocument;
  readonly headerValues: InvoiceHeaderValues;
  readonly computed: ComputedInvoice | null;
}

interface DiffItem {
  id: string;
  label: string;
  text: string | null;
  value: string;
}

function compareItems(
  target: InvoiceDifference["target"],
  before: readonly DiffItem[],
  after: readonly DiffItem[],
): InvoiceDifference[] {
  const old = new Map(before.map((item) => [item.id, item]));
  const fresh = new Set(after.map((item) => item.id));
  const diffs: InvoiceDifference[] = [];
  for (const item of before) {
    if (!fresh.has(item.id)) {
      diffs.push({ kind: "removed", target, id: item.id, label: item.label, before: item.text, after: null });
    }
  }
  for (const item of after) {
    const prev = old.get(item.id);
    if (!prev) {
      diffs.push({ kind: "added", target, id: item.id, label: item.label, before: null, after: item.text });
    } else if (prev.value !== item.value) {
      diffs.push({ kind: "changed", target, id: item.id, label: item.label, before: prev.text, after: item.text });
    }
  }
  return diffs;
}

function rowItems(side: RevisionSide): DiffItem[] {
  const computedRows = new Map(
    side.computed?.sections.flatMap((s) => s.rows.map((r) => [r.id, r.cells] as const)) ?? [],
  );
  const descCol = side.document.columns.find((c) => c.role === "description");
  return side.document.sections.flatMap((section) =>
    section.rows.map((row) => {
      const cells = computedRows.get(row.id) ?? row.cells;
      const values = side.document.columns
        .map((c) => `${c.label}: ${cells[c.id] ?? ""}`)
        .join("; ");
      const label = (descCol && cells[descCol.id]) || "Row";
      const formula = row.formula === null ? "" : `; Formula: ${row.formula}`;
      const text = `Section: ${section.title}; ${values}${formula}`;
      return { id: row.id, label, text, value: JSON.stringify([values, row.formula, section.id]) };
    }),
  );
}

function headerItems(side: RevisionSide): DiffItem[] {
  const printed = new Map(side.computed?.header.cells.map((c) => [c.id, c.value]));
  return side.document.header.cells.map((cell) => {
    const text =
      cell.source.kind === "input"
        ? (side.headerValues[cell.id] ?? cell.source.defaultValue)
        : cell.source.kind === "text"
          ? cell.source.text
          : (printed.get(cell.id) ?? null);
    return { id: cell.id, label: cell.label, text, value: JSON.stringify([cell, text]) };
  });
}

function moved(
  target: InvoiceDifference["target"],
  before: readonly { id: string; label: string }[],
  after: readonly { id: string; label: string }[],
): InvoiceDifference[] {
  const kept = new Set(after.map((i) => i.id));
  const was = new Map(before.filter((i) => kept.has(i.id)).map((i, idx) => [i.id, idx]));
  return after.flatMap(({ id, label }, idx) => {
    const from = was.get(id);
    if (from === undefined || from === idx) return [];
    return [
      {
        kind: "changed" as const,
        target,
        id,
        label,
        before: `Position ${from + 1}`,
        after: `Position ${idx + 1}`,
      },
    ];
  });
}

export function describeRevisionDifferences(
  stored: StoredInvoice,
  next: StoredInvoice,
  beforeSide: RevisionSide,
  afterSide: RevisionSide,
): InvoiceDifference[] {
  const bothComputed = beforeSide.computed !== null && afterSide.computed !== null;
  const headerBefore = bothComputed ? beforeSide : { ...beforeSide, computed: null };
  const headerAfter = bothComputed ? afterSide : { ...afterSide, computed: null };

  const constants = (s: RevisionSide): DiffItem[] =>
    s.document.constants.map((c) => ({ id: c.id, label: c.label, text: c.value, value: JSON.stringify(c) }));
  const columns = (s: RevisionSide): DiffItem[] =>
    s.document.columns.map((c) => ({ id: c.id, label: c.label, text: c.formula ?? c.label, value: JSON.stringify(c) }));
  const sections = (s: RevisionSide): DiffItem[] =>
    s.document.sections.map((sec) => ({
      id: sec.id,
      label: sec.title,
      text: sec.title,
      value: JSON.stringify([sec.title, sec.subtotal]),
    }));
  const charges = (s: RevisionSide): DiffItem[] =>
    s.document.sections.flatMap((sec) =>
      sec.charges.map((ch) => ({ id: ch.id, label: ch.label, text: ch.formula, value: JSON.stringify(ch) })),
    );
  const total = (s: RevisionSide): DiffItem[] => {
    const amount = s.computed?.grandTotal.amount ?? null;
    const { id, label, formula } = s.document.grandTotal;
    return [{ id, label, text: amount, value: JSON.stringify([amount, label, formula]) }];
  };

  const diffs: InvoiceDifference[] = [
    ...compareItems("header", headerItems(headerBefore), headerItems(headerAfter)),
    ...compareItems("constant", constants(beforeSide), constants(afterSide)),
    ...compareItems("column", columns(beforeSide), columns(afterSide)),
    ...compareItems("section", sections(beforeSide), sections(afterSide)),
    ...compareItems("row", rowItems(beforeSide), rowItems(afterSide)),
    ...compareItems("charge", charges(beforeSide), charges(afterSide)),
    ...compareItems("total", total(beforeSide), total(afterSide)),
  ];

  const grid = (s: RevisionSide) => `${s.document.header.cols} columns, ${s.document.header.rows} rows`;
  if (grid(beforeSide) !== grid(afterSide)) {
    diffs.push({ kind: "changed", target: "header", id: null, label: "Header grid", before: grid(beforeSide), after: grid(afterSide) });
  }
  diffs.push(
    ...moved("column", beforeSide.document.columns, afterSide.document.columns),
    ...moved(
      "section",
      beforeSide.document.sections.map((s) => ({ id: s.id, label: s.title })),
      afterSide.document.sections.map((s) => ({ id: s.id, label: s.title })),
    ),
  );

  const printed = stored.computedSnapshot;
  if (printed) {
    const fieldPairs = [
      ["billedTo", "Billed to", afterSide.computed ? afterSide.computed.billedTo : (next.recipientName ?? printed.billedTo)],
      ["dueDate", "Due date", next.dueDate],
      ["paymentTerms", "Payment terms", next.paymentTerms],
      ["exchangeRate", "Exchange rate", next.exchangeRate],
    ] as const;
    for (const [field, label, afterVal] of fieldPairs) {
      if (printed[field] !== afterVal) {
        diffs.push({ kind: "changed", target: "field", id: null, label, before: printed[field], after: afterVal });
      }
    }
  }
  // The expense totals that would change; a cell or a row shows the rest.
  const totalsBefore = printed?.expenseValues ?? {};
  for (const [token, after] of Object.entries(afterSide.computed?.expenseValues ?? {})) {
    const before = totalsBefore[token];
    if (before !== undefined && before !== after) {
      diffs.push({ kind: "changed", target: "field", id: null, label: token, before, after });
    }
  }
  return diffs;
}

export function applyRevisionRequest(
  stored: StoredInvoice,
  request: PreviewInvoiceRevisionRequest,
): { next: StoredInvoice } | { response: Response } {
  if (stored.clientId && request.recipientName !== null) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Request validation failed", [
        { field: "recipientName", message: "The invoice has a client; it takes no recipient name" },
      ]),
    };
  }
  const dueError = assertDueDateResponse(stored.issueDate, request.dueDate);
  if (dueError) return { response: dueError };
  return {
    next: {
      ...stored,
      document: request.document,
      headerValues: request.headerValues,
      recipientName: stored.clientId ? null : request.recipientName,
      dueDate: request.dueDate,
      paymentTerms: request.paymentTerms,
      exchangeRate: request.exchangeRate,
    },
  };
}

export function resolveActorMembershipId(context: InvoiceContext): string | null {
  const current = context.db.getCurrentUser();
  const membership = context.db.data.tenantMembers.find(
    (m) => m.tenantId === context.tenantId && m.userId === current.id && m.status === "Active",
  );
  if (membership) return membership.id;

  const staff = context.db.data.officeStaff.find(
    (s) => s.officeId === context.officeId && s.userId === current.id && s.status !== "Revoked",
  );
  if (staff) return staff.id;

  const fallbackStaff = context.db.data.officeStaff.find(
    (s) => s.officeId === context.officeId && s.status !== "Revoked",
  );
  if (!fallbackStaff) return null;
  const fallbackMembership = context.db.data.tenantMembers.find(
    (m) => m.tenantId === context.tenantId && m.userId === fallbackStaff.userId,
  );
  return fallbackMembership?.id ?? fallbackStaff.id;
}

export function takeIssuedNumber(
  context: InvoiceContext,
  template: MockInvoiceTemplate,
  issueDate: string,
): string {
  const state = getInvoicesState(context);
  const seq = state.issuedSeq;
  state.issuedSeq += 1;
  return `${template.code}-${issueDate.slice(0, 4)}-${String(seq).padStart(4, "0")}`;
}

export function postInvoiceToLedger(
  context: InvoiceContext,
  entry: {
    readonly kind: "charge" | "charge_reversal";
    readonly clientId: string | null;
    readonly invoiceId: string;
    readonly totalMinor: number;
    /** `null` is the office currency. */
    readonly currency: string | null;
    readonly documentType: InvoiceDocumentType;
    readonly occurredOn: string;
    readonly reason?: string | null;
  },
): void {
  // An estimate is a document only: it never touches the ledger.
  if (entry.documentType === "estimate") return;
  if (!entry.clientId || entry.totalMinor === 0) return;
  const finances = getFinancesOfficeState(context.db, context.tenantId, context.officeId);
  finances.entries.push({
    id: uuidV7(),
    clientId: entry.clientId,
    kind: entry.kind,
    amountMinor: entry.kind === "charge" ? entry.totalMinor : -entry.totalMinor,
    currency: entry.currency,
    occurredOn: entry.occurredOn,
    reason: entry.reason ?? null,
    paymentId: null,
    sourceType: "invoice",
    sourceId: entry.invoiceId,
    createdBy: null,
    createdAt: nowIso(),
  });
}

export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  return keysA.length === keysB.length && keysA.every((k) => Object.hasOwn(objB, k) && deepEqual(objA[k], objB[k]));
}
