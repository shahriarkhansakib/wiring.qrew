import type {
  ComputedInvoice,
  InvoiceDocument,
  InvoiceDto,
  InvoiceHeaderValues,
  InvoiceListItemDto,
  InvoiceProblem,
  InvoiceStatus,
} from "@/contracts/qrew1/invoices";
import type { CustomerDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { computeDocument, validateDocument, type DocumentError } from "@/lib/formula";
import { currencyExponent } from "@/lib/money";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "./commerce-products-state";
import { todayDateString } from "./finances-state";
import {
  getInvoiceTemplateState,
  type MockInvoiceTemplate,
} from "./invoice-template-state";
import { nowIso, resolveOffice } from "./office-state";

export interface StoredInvoice {
  id: string;
  templateId: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface OfficeInvoicesState {
  invoices: StoredInvoice[];
  draftSeq: number;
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
  if (!template || !version) return { invoices: [], draftSeq: 0 };

  const client = getCommerceOfficeState(context.db, context.tenantId, context.officeId).customers.find(
    (c) => c.status === "active",
  );
  const invoice = (
    seq: number,
    status: InvoiceStatus,
    recipient: { clientId: string | null; recipientName: string | null },
  ): StoredInvoice => ({
    id: uuidV7(Date.parse(at) + seq),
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
    createdAt: at,
    updatedAt: at,
  });
  const named = (name: string) => ({ clientId: null, recipientName: name });
  return {
    invoices: [
      invoice(3, "draft", client ? { clientId: client.id, recipientName: null } : named("Meghna Traders")),
      invoice(2, "draft", named("Rupsha Exports")),
      invoice(1, "issued", named("Pashur Shipping")),
    ],
    draftSeq: 3,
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

/** `client` header cells read the live client while the invoice is a draft. */
function clientCellValues(context: InvoiceContext, invoice: StoredInvoice): Record<string, string> {
  const client = invoice.clientId ? findClient(context, invoice.clientId) : undefined;
  const values: Record<string, string> = {};
  for (const cell of invoice.document.header.cells) {
    if (cell.source.kind !== "client") continue;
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
): { computed: ComputedInvoice | null; problems: InvoiceProblem[] } {
  const currency = officeCurrency(context);
  const invoiceFields = {
    number: invoice.issuedNumber ?? invoice.draftNumber,
    issue_date: invoice.issueDate ?? "",
    due_date: invoice.dueDate ?? "",
    payment_terms: invoice.paymentTerms ?? "",
    ...(invoice.exchangeRate ? { exchange_rate: invoice.exchangeRate } : {}),
  };
  const result = computeDocument(invoice.document, {
    headerValues: { ...invoice.headerValues, ...clientCellValues(context, invoice) },
    invoiceFields,
    minorDigits: currencyExponent(currency),
  });
  const problems = validateDocument(invoice.document, { kind: "general" }).map(toProblem);
  if (!result.ok) {
    if (!problems.some((p) => p.code === result.error.code)) problems.push(toProblem(result.error));
    return { computed: null, problems };
  }
  return {
    computed: {
      ...result.value,
      currency,
      billedTo: billedTo(context, invoice),
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      paymentTerms: invoice.paymentTerms,
      exchangeRate: invoice.exchangeRate,
    },
    problems,
  };
}

export function toListItem(context: InvoiceContext, invoice: StoredInvoice): InvoiceListItemDto {
  return {
    id: invoice.id,
    kind: "general",
    templateId: invoice.templateId,
    status: invoice.status,
    draftNumber: invoice.draftNumber,
    issuedNumber: invoice.issuedNumber,
    clientId: invoice.clientId,
    recipientName: invoice.recipientName,
    billedTo: billedTo(context, invoice),
    totalMinor: computeInvoice(context, invoice).computed?.totalMinor ?? 0,
    currency: officeCurrency(context),
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    revisionNo: 0,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

export function toInvoiceDto(context: InvoiceContext, invoice: StoredInvoice): InvoiceDto {
  return {
    ...toListItem(context, invoice),
    templateVersionId:
      templateVersion(context, invoice.templateId, invoice.templateVersionNo)?.id ?? invoice.templateId,
    templateVersionNo: invoice.templateVersionNo,
    document: invoice.document,
    headerValues: invoice.headerValues,
    ...computeInvoice(context, invoice),
    paymentTerms: invoice.paymentTerms,
    exchangeRate: invoice.exchangeRate,
    lockVersion: invoice.lockVersion,
    voidReason: null,
    voidedAt: null,
    voidedBy: null,
    pdfWarnings: [],
  };
}

export function newDraft(
  context: InvoiceContext,
  template: MockInvoiceTemplate,
  recipient: { clientId: string | null; recipientName: string | null },
): StoredInvoice {
  const state = getInvoicesState(context);
  state.draftSeq += 1;
  const versionNo = template.latestVersionNo;
  const due = new Date();
  due.setDate(due.getDate() + (template.defaultDueDays ?? 0));
  const invoice: StoredInvoice = {
    id: uuidV7(),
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
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  state.invoices.push(invoice);
  return invoice;
}
