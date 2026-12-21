import type {
  ComputedInvoice,
  InvoiceDocument,
  InvoiceDto,
  InvoiceHeaderValues,
  InvoiceListItemDto,
  InvoiceProblem,
  InvoiceStatus,
  InvoiceTemplateListItemDto,
} from "@/contracts/qrew1/invoices";
import type { CustomerDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { computeDocument, validateDocument, type DocumentError } from "@/lib/formula";
import { currencyExponent } from "@/lib/money";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "./commerce-products-state";
import { todayDateString } from "./finances-state";
import { SEED_DOC_IDS, SEED_TEMPLATE_IDS, id, serviceTemplateDocument } from "./invoices-seed";
import { nowIso, resolveOffice } from "./office-state";

/** A published template with its versions, oldest first. #252 owns editing them. */
export interface StoredTemplate extends Omit<InvoiceTemplateListItemDto, "latestVersionNo" | "createdAt" | "updatedAt"> {
  versions: { id: string; document: InvoiceDocument }[];
  defaultPaymentTerms: string | null;
  defaultDueDays: number | null;
}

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
  templates: StoredTemplate[];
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

export function draftNumber(seq: number): string {
  return `DRAFT-SRV-${String(seq).padStart(4, "0")}`;
}

function seedState(context: InvoiceContext): OfficeInvoicesState {
  const at = "2026-03-01T10:00:00.000Z";
  const template = (
    templateId: string,
    name: string,
    code: string,
    isDefault: boolean,
    versions: StoredTemplate["versions"],
  ): StoredTemplate => ({
    id: templateId,
    kind: "general",
    name,
    code,
    description: "",
    status: "active",
    isDefault,
    lockVersion: 0,
    versions,
    defaultPaymentTerms: "Payable within 15 days",
    defaultDueDays: 15,
  });
  const templates = [
    template(SEED_TEMPLATE_IDS.service, "Service invoice", "SRV", true, [
      { id: id(201), document: serviceTemplateDocument(1) },
      { id: id(202), document: serviceTemplateDocument(2) },
    ]),
    template(SEED_TEMPLATE_IDS.draftOnly, "Unpublished layout", "NEW", false, []),
  ];

  const client = getCommerceOfficeState(context.db, context.tenantId, context.officeId).customers.find(
    (c) => c.status === "active",
  );
  const invoice = (
    seq: number,
    versionNo: 1 | 2,
    status: InvoiceStatus,
    recipient: { clientId: string | null; recipientName: string | null },
  ): StoredInvoice => {
    const document = serviceTemplateDocument(versionNo);
    const first = document.sections[0]!.rows[0]!;
    first.cells[SEED_DOC_IDS.quantity] = String(seq);
    return {
      id: uuidV7(Date.parse(at) + seq),
      templateId: SEED_TEMPLATE_IDS.service,
      templateVersionNo: versionNo,
      status,
      draftNumber: draftNumber(seq),
      issuedNumber: status === "issued" ? `SRV-2026-${String(seq).padStart(4, "0")}` : null,
      ...recipient,
      document,
      headerValues: {},
      issueDate: status === "issued" ? "2026-03-02" : null,
      dueDate: "2026-03-16",
      paymentTerms: "Payable within 15 days",
      exchangeRate: null,
      lockVersion: 0,
      createdAt: at,
      updatedAt: at,
    };
  };
  const named = (name: string) => ({ clientId: null, recipientName: name });
  return {
    templates,
    invoices: [
      invoice(3, 1, "draft", client ? { clientId: client.id, recipientName: null } : named("Meghna Traders")),
      invoice(2, 2, "draft", named("Rupsha Exports")),
      invoice(1, 2, "issued", named("Pashur Shipping")),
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

export function toTemplateListItem(template: StoredTemplate): InvoiceTemplateListItemDto {
  const { id, kind, name, code, description, status, isDefault, lockVersion, versions } = template;
  const at = "2026-03-01T10:00:00.000Z";
  return {
    id,
    kind,
    name,
    code,
    description,
    status,
    isDefault,
    lockVersion,
    latestVersionNo: versions.length,
    createdAt: at,
    updatedAt: at,
  };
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
  const template = getInvoicesState(context).templates.find((t) => t.id === invoice.templateId);
  return {
    ...toListItem(context, invoice),
    templateVersionId: template?.versions[invoice.templateVersionNo - 1]?.id ?? id(201),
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
  template: StoredTemplate,
  recipient: { clientId: string | null; recipientName: string | null },
): StoredInvoice {
  const state = getInvoicesState(context);
  state.draftSeq += 1;
  const versionNo = template.versions.length;
  const due = new Date();
  due.setDate(due.getDate() + (template.defaultDueDays ?? 0));
  const invoice: StoredInvoice = {
    id: uuidV7(),
    templateId: template.id,
    templateVersionNo: versionNo,
    status: "draft",
    draftNumber: draftNumber(state.draftSeq),
    issuedNumber: null,
    ...recipient,
    document: structuredClone(template.versions[versionNo - 1]!.document),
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
