import type {
  ComputedInvoice,
  InvoiceDocument,
  InvoiceDto,
  InvoiceHeaderValues,
  InvoiceKind,
  InvoiceListItemDto,
  InvoiceProblem,
  InvoiceStatus,
} from "@/contracts/qrew1/invoices";
import type { CustomerDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { computeDocument, validateDocument, type DocumentError } from "@/lib/formula";
import { engineDocumentFor, expenseTokens, referencedTokens } from "@/lib/invoice-file-values";
import { currencyExponent } from "@/lib/money";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "./commerce-products-state";
import { todayDateString } from "./finances-state";
import { fileInputs, invoiceFile } from "./invoices-file";
import {
  getInvoiceTemplateState,
  type MockInvoiceTemplate,
} from "./invoice-template-state";
import { detectPdfWarnings } from "./invoices-pdf";
import { resolveActorMembershipId, type FrozenValues } from "./invoices-revisions";
import { nowIso, resolveOffice } from "./office-state";

export interface StoredInvoiceRevision {
  id: string;
  invoiceId: string;
  revisionNo: number;
  document: InvoiceDocument;
  computedSnapshot: ComputedInvoice;
  totalMinor: number;
  reason: string | null;
  authorId: string | null;
  createdAt: string;
}

export interface StoredInvoice {
  id: string;
  kind: InvoiceKind;
  templateId: string;
  /** Set exactly when `kind` is `file`. */
  fileId: string | null;
  templateVersionNo: number;
  status: InvoiceStatus;
  draftNumber: string;
  issuedNumber: string | null;
  clientId: string | null;
  recipientName: string | null;
  document: InvoiceDocument;
  headerValues: InvoiceHeaderValues;
  issueDate: string | null;
  dueDate: string | null;
  paymentTerms: string | null;
  exchangeRate: string | null;
  lockVersion: number;
  revisionNo: number;
  computedSnapshot: ComputedInvoice | null;
  totalMinor: number;
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
  revisions: StoredInvoiceRevision[];
  createdAt: string;
  updatedAt: string;
}

export interface OfficeInvoicesState {
  invoices: StoredInvoice[];
  draftSeq: number;
  issuedSeq: number;
}

export interface InvoiceContext {
  db: DataStore;
  tenantId: string;
  officeId: string;
}

const STATE_BY_DB = new WeakMap<DataStore, Map<string, OfficeInvoicesState>>();

export function officeCurrency({ db, officeId }: InvoiceContext): string {
  const resolved = resolveOffice(db, { officeId });
  return "state" in resolved ? resolved.state.currency : "USD";
}

export function findClient({ db, tenantId, officeId }: InvoiceContext, clientId: string): CustomerDto | undefined {
  return getCommerceOfficeState(db, tenantId, officeId).customers.find(
    (c) => c.id.toLowerCase() === clientId.toLowerCase(),
  );
}

export function draftNumber(code: string, seq: number): string {
  return `DRAFT-${code}-${String(seq).padStart(4, "0")}`;
}

/** The published versions of one template (#252's mock owns them). */
export function templateVersion(context: InvoiceContext, templateId: string, versionNo: number) {
  return getInvoiceTemplateState(context.db, context.officeId).versions.find(
    (v) => v.templateId === templateId && v.versionNo === versionNo,
  );
}

/** Two drafts and an issued invoice from the office's default template, if it has one. */
function seedState(context: InvoiceContext): OfficeInvoicesState {
  const at = "2026-03-01T10:00:00.000Z";
  const template = getInvoiceTemplateState(context.db, context.officeId).templates.find(
    (t) => t.isDefault && t.latestVersionNo > 0,
  );
  const version = template && templateVersion(context, template.id, template.latestVersionNo);
  if (!template || !version) return { invoices: [], draftSeq: 0, issuedSeq: 1 };

  const client = getCommerceOfficeState(context.db, context.tenantId, context.officeId).customers.find(
    (c) => c.status === "active",
  );
  const invoice = (
    seq: number,
    status: InvoiceStatus,
    recipient: { clientId: string | null; recipientName: string | null },
  ): StoredInvoice => {
    const base: StoredInvoice = {
      id: uuidV7(Date.parse(at) + seq),
      kind: "general",
      fileId: null,
      templateId: template.id,
      templateVersionNo: version.versionNo,
      status,
      draftNumber: draftNumber(template.code, seq),
      issuedNumber: status === "issued" ? `${template.code}-2026-${String(seq).padStart(4, "0")}` : null,
      ...recipient,
      document: structuredClone(version.document),
      headerValues: {},
      issueDate: status === "issued" ? "2026-03-02" : null,
      dueDate: "2026-03-16",
      paymentTerms: "Payable within 15 days",
      exchangeRate: null,
      lockVersion: 0,
      revisionNo: 0,
      computedSnapshot: null,
      totalMinor: 0,
      voidReason: null,
      voidedAt: null,
      voidedBy: null,
      revisions: [],
      createdAt: at,
      updatedAt: at,
    };
    if (status === "issued") {
      const { computed } = computeInvoice(context, base);
      if (computed) {
        base.computedSnapshot = computed;
        base.totalMinor = computed.totalMinor;
        base.revisions = [
          {
            id: uuidV7(Date.parse(at) + seq + 100),
            invoiceId: base.id,
            revisionNo: 0,
            document: structuredClone(base.document),
            computedSnapshot: computed,
            totalMinor: computed.totalMinor,
            reason: null,
            authorId: resolveActorMembershipId(context),
            createdAt: at,
          },
        ];
      }
    }
    return base;
  };
  const named = (name: string) => ({ clientId: null, recipientName: name });
  return {
    invoices: [
      invoice(3, "draft", client ? { clientId: client.id, recipientName: null } : named("Meghna Traders")),
      invoice(2, "draft", named("Rupsha Exports")),
      invoice(1, "issued", named("Pashur Shipping")),
    ],
    draftSeq: 3,
    issuedSeq: 2,
  };
}

export function getInvoicesState(context: InvoiceContext): OfficeInvoicesState {
  let byOffice = STATE_BY_DB.get(context.db);
  if (!byOffice) {
    byOffice = new Map();
    STATE_BY_DB.set(context.db, byOffice);
  }
  const key = `${context.tenantId}:${context.officeId}`;
  let state = byOffice.get(key);
  if (!state) {
    state = seedState(context);
    byOffice.set(key, state);
  }
  return state;
}

export function billedTo(context: InvoiceContext, invoice: StoredInvoice): string | null {
  if (invoice.clientId) return findClient(context, invoice.clientId)?.name ?? null;
  return invoice.recipientName;
}

/** `client` header cells read the live client while the invoice is a draft or when refreshed. */
function clientCellValues(
  context: InvoiceContext,
  invoice: StoredInvoice,
  frozen?: FrozenValues,
): Record<string, string> {
  const client = invoice.clientId ? findClient(context, invoice.clientId) : undefined;
  const activeFrozen = invoice.clientId ? frozen : undefined;
  const values: Record<string, string> = {};
  for (const cell of invoice.document.header.cells) {
    if (cell.source.kind !== "client") continue;
    if (activeFrozen && Object.hasOwn(activeFrozen.cells, cell.id)) {
      values[cell.id] = activeFrozen.cells[cell.id];
      continue;
    }
    const { field } = cell.source;
    let value: unknown;
    if (field === "name") value = client?.name ?? invoice.recipientName;
    else if (field === "phone") value = client?.phone;
    else if (field === "email") value = client?.email;
    else value = client?.fields[field];
    values[cell.id] = value === null || value === undefined ? "" : String(value);
  }
  return values;
}

function toProblem(error: DocumentError): InvoiceProblem {
  return { code: error.code, message: error.message, location: error.location };
}

export function computeInvoice(
  context: InvoiceContext,
  invoice: StoredInvoice,
  frozen?: FrozenValues,
): { computed: ComputedInvoice | null; problems: InvoiceProblem[] } {
  const currency = officeCurrency(context);
  const invoiceFields = {
    number: invoice.issuedNumber ?? invoice.draftNumber,
    issue_date: invoice.issueDate ?? "",
    due_date: invoice.dueDate ?? "",
    payment_terms: invoice.paymentTerms ?? "",
    ...(invoice.exchangeRate ? { exchange_rate: invoice.exchangeRate } : {}),
  };
  const headerValues = { ...invoice.headerValues, ...clientCellValues(context, invoice, frozen) };
  const fromFile = fileInputs(context, invoice, currency, headerValues, frozen);
  if (fromFile.blocked) return { computed: null, problems: fromFile.problems };

  const engineDocument = engineDocumentFor(invoice.document, headerValues);
  const result = computeDocument(engineDocument, {
    headerValues,
    invoiceFields,
    minorDigits: currencyExponent(currency),
    resolveExpenseCategory: fromFile.expenseOf,
  });
  const problems = [
    ...fromFile.problems,
    ...validateDocument(engineDocument, { kind: invoice.kind })
      .filter(({ location }) => !("sectionId" in location && location.sectionId === null))
      .map(toProblem),
  ];
  if (!result.ok) {
    if (!problems.some((p) => p.code === result.error.code)) problems.push(toProblem(result.error));
    return { computed: null, problems };
  }
  const expenseValues = Object.fromEntries(
    expenseTokens(referencedTokens(invoice.document)).flatMap((token) => {
      const value = fromFile.expenseOf(token);
      return value === undefined ? [] : [[token, value]];
    }),
  );
  const activeFrozen = invoice.clientId ? frozen : undefined;
  return {
    computed: {
      ...result.value,
      currency,
      billedTo: activeFrozen ? activeFrozen.billedTo : billedTo(context, invoice),
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      paymentTerms: invoice.paymentTerms,
      exchangeRate: invoice.exchangeRate,
      ...(Object.keys(expenseValues).length > 0 ? { expenseValues } : {}),
    },
    problems,
  };
}

export function invoiceRenderMeta(context: InvoiceContext, invoice: StoredInvoice) {
  const officeName = context.db.getOfficeById(context.officeId)?.name ?? "";
  const templateName =
    getInvoiceTemplateState(context.db, context.officeId).templates.find(
      (t) => t.id === invoice.templateId,
    )?.name ?? "";
  return {
    officeName,
    templateName,
    number: invoice.issuedNumber ?? invoice.draftNumber,
    paymentTerms: invoice.paymentTerms,
    voidReason: invoice.voidReason,
  };
}

export function toListItem(context: InvoiceContext, invoice: StoredInvoice): InvoiceListItemDto {
  const isSnapshot = invoice.status !== "draft";
  const computed = isSnapshot ? invoice.computedSnapshot : computeInvoice(context, invoice).computed;
  return {
    id: invoice.id,
    kind: invoice.kind,
    templateId: invoice.templateId,
    fileId: invoice.fileId,
    fileNumber: invoiceFile(context, invoice)?.displayNumber ?? null,
    status: invoice.status,
    draftNumber: invoice.draftNumber,
    issuedNumber: invoice.issuedNumber,
    clientId: invoice.clientId,
    recipientName: invoice.recipientName,
    billedTo: isSnapshot ? (invoice.computedSnapshot?.billedTo ?? billedTo(context, invoice)) : billedTo(context, invoice),
    // A file draft that does not compute shows 0: its stored total is as old as its last save.
    totalMinor:
      computed?.totalMinor ?? (invoice.fileId && !isSnapshot ? 0 : invoice.totalMinor),
    currency: officeCurrency(context),
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    revisionNo: invoice.revisionNo,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

export function toInvoiceDto(context: InvoiceContext, invoice: StoredInvoice): InvoiceDto {
  const isSnapshot = invoice.status !== "draft";
  const result = isSnapshot
    ? { computed: invoice.computedSnapshot, problems: [] as InvoiceProblem[] }
    : computeInvoice(context, invoice);
  const pdfWarnings = result.computed
    ? detectPdfWarnings(result.computed, invoiceRenderMeta(context, invoice))
    : [];
  return {
    ...toListItem(context, invoice),
    templateVersionId:
      templateVersion(context, invoice.templateId, invoice.templateVersionNo)?.id ?? invoice.templateId,
    templateVersionNo: invoice.templateVersionNo,
    document: invoice.document,
    headerValues: invoice.headerValues,
    ...result,
    paymentTerms: invoice.paymentTerms,
    exchangeRate: invoice.exchangeRate,
    lockVersion: invoice.lockVersion,
    voidReason: invoice.voidReason,
    voidedAt: invoice.voidedAt,
    voidedBy: invoice.voidedBy,
    pdfWarnings,
  };
}

export function newDraft(
  context: InvoiceContext,
  template: MockInvoiceTemplate,
  recipient: { clientId: string | null; recipientName: string | null },
  fileId: string | null = null,
): StoredInvoice {
  const state = getInvoicesState(context);
  state.draftSeq += 1;
  const versionNo = template.latestVersionNo;
  const due = new Date();
  due.setDate(due.getDate() + (template.defaultDueDays ?? 0));
  const invoice: StoredInvoice = {
    id: uuidV7(),
    kind: template.kind,
    fileId,
    templateId: template.id,
    templateVersionNo: versionNo,
    status: "draft",
    draftNumber: draftNumber(template.code, state.draftSeq),
    issuedNumber: null,
    ...recipient,
    document: structuredClone(templateVersion(context, template.id, versionNo)!.document),
    headerValues: {},
    issueDate: null,
    dueDate: template.defaultDueDays === null ? null : todayDateString(due),
    paymentTerms: template.defaultPaymentTerms,
    exchangeRate: null,
    lockVersion: 0,
    revisionNo: 0,
    computedSnapshot: null,
    totalMinor: 0,
    voidReason: null,
    voidedAt: null,
    voidedBy: null,
    revisions: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  state.invoices.push(invoice);
  return invoice;
}
