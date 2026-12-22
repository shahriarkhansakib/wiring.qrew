import { HttpResponse, http } from "msw";
import {
  ApplyInvoiceTemplateUpgradeRequestSchema,
  CreateInvoiceRequestSchema,
  ListInvoicesQuerySchema,
  UpdateInvoiceRequestSchema,
  type ListInvoicesQuery,
  type InvoiceListItemDto,
  type UpdateInvoiceRequest,
} from "@/contracts/qrew1/invoices";
import { UuidV7Schema } from "@/contracts/qrew1/common";
import { can } from "@/lib/access";
import { usesFileValues } from "@/lib/invoice-file-values";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { classifyInvoiceChanges } from "../invoices-changes";
import {
  fileBillableError,
  fileClientError,
  fileNotFound,
  findInvoiceFile,
  invalidFileId,
  invoiceFile,
} from "../invoices-file";
import { createInvoiceLifecycleHandlers } from "../invoices-lifecycle-handlers";
import { invoicePermission, type InvoiceAction } from "../invoices-permissions";
import { getEnabledOfficeModuleKeys } from "../office-modules-state";
import {
  computeInvoice,
  findClient,
  getInvoicesState,
  newDraft,
  templateVersion,
  toInvoiceDto,
  toListItem,
  type InvoiceContext,
  type StoredInvoice,
} from "../invoices-state";
import { upgradeInvoiceDocument } from "../invoices-upgrade";
import { getInvoiceTemplateState } from "../invoice-template-state";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { nowIso, paginate, parseJsonBody, searchParams } from "../office-state";
import { buildAccessSnapshot } from "./access";

const OFFICE = "*/api/v1/tenants/:tenantId/offices/:officeId";
const INVOICES = `${OFFICE}/invoices`;
const INVOICE = `${INVOICES}/:invoiceId`;

function allowed(context: InvoiceContext, permission: string): boolean {
  return can(buildAccessSnapshot(context.db), permission, {
    type: "office",
    tenantId: context.tenantId,
    officeId: context.officeId,
  }).allowed;
}

const forbidden = (permission: string) =>
  errorResponse(403, "FORBIDDEN", `You need the ${permission} permission`);

function resolve(
  params: Record<string, unknown>,
  permission: string,
): { context: InvoiceContext } | { response: Response } {
  const db = getMockDb();
  const resolved = resolveTenantAndOffice(db, params);
  if ("response" in resolved) return resolved;
  const context = { db, tenantId: resolved.tenantId, officeId: resolved.officeRecord.id };
  if (!allowed(context, permission)) return { response: forbidden(permission) };
  return { context };
}

function resolveInvoice(
  params: Record<string, unknown>,
  permission: string,
): { context: InvoiceContext; invoice: StoredInvoice } | { response: Response } {
  const resolved = resolve(params, permission);
  if ("response" in resolved) return resolved;
  const invoiceId = UuidV7Schema.safeParse(params.invoiceId);
  if (!invoiceId.success) {
    return { response: errorResponse(422, "VALIDATION_ERROR", "Invalid invoice id") };
  }
  const invoice = getInvoicesState(resolved.context).invoices.find((i) => i.id === invoiceId.data);
  if (!invoice) {
    return { response: errorResponse(404, "INVOICE_NOT_FOUND", "Invoice not found") };
  }
  return { context: resolved.context, invoice };
}

/** Either kind's key admits the actor, then the invoice's own key is demanded. */
function resolveForAction(
  params: Record<string, unknown>,
  action: InvoiceAction,
): { context: InvoiceContext; invoice: StoredInvoice } | { response: Response } {
  const general = resolveInvoice(params, invoicePermission("general", action));
  const resolved =
    "response" in general && general.response.status === 403
      ? resolveInvoice(params, invoicePermission("file", action))
      : general;
  if ("response" in resolved) return resolved;
  const key = invoicePermission(resolved.invoice.kind, action);
  return allowed(resolved.context, key) ? resolved : { response: forbidden(key) };
}

const notDraft = () =>
  errorResponse(409, "INVOICE_NOT_DRAFT", "Only a draft invoice can be changed here");

const staleLock = () =>
  errorResponse(409, "INVOICE_VERSION_CONFLICT", "This invoice was changed by someone else");

function clientError(context: InvoiceContext, clientId: string): Response | null {
  const client = findClient(context, clientId);
  if (!client) return errorResponse(404, "CUSTOMER_NOT_FOUND", "Client not found");
  if (client.status === "archived") {
    return errorResponse(409, "RECORD_ARCHIVED", "This client is archived");
  }
  return null;
}

function compare(a: InvoiceListItemDto, b: InvoiceListItemDto, sort: ListInvoicesQuery["sort"]): number {
  if (sort === "total") return a.totalMinor - b.totalMinor;
  const key = (i: InvoiceListItemDto) =>
    sort === "number"
      ? (i.issuedNumber ?? i.draftNumber)
      : sort === "issueDate"
        ? (i.issueDate ?? "")
        : sort === "dueDate"
          ? (i.dueDate ?? "")
          : `${i.createdAt}${i.id}`;
  return key(a).localeCompare(key(b));
}

/**
 * The submitted draft applied to the stored one, or the error the save would answer. A preview
 * runs the same checks except the lock version, and stores nothing.
 */
function applyUpdate(
  context: InvoiceContext,
  invoice: StoredInvoice,
  body: UpdateInvoiceRequest,
): { next: StoredInvoice } | { response: Response } {
  const changes = classifyInvoiceChanges(invoice.document, body.document);
  if (changes.lockedRowId) {
    return {
      response: errorResponse(422, "INVOICE_ROW_LOCKED", "A locked row's values cannot change", [
        { field: `rows.${changes.lockedRowId}`, message: "This row is locked" },
      ]),
    };
  }
  const missing = changes.keys.find((key) => !allowed(context, key));
  if (missing) return { response: forbidden(missing) };
  if (body.clientId && body.clientId !== invoice.clientId) {
    const failed = clientError(context, body.clientId);
    if (failed) return { response: failed };
  }
  if (invoice.kind !== "file" && usesFileValues(changes.document)) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Request validation failed", [
        { field: "document", message: "Only a file invoice can read file values or expenses" },
      ]),
    };
  }
  const file = invoiceFile(context, invoice);
  if (file && body.clientId !== invoice.clientId) {
    const mismatch = fileClientError(file, body.clientId);
    if (mismatch) return { response: mismatch };
  }
  // The stored lock version is bumped by the caller, never taken from the body.
  return {
    next: { ...invoice, ...body, lockVersion: invoice.lockVersion, document: changes.document },
  };
}

export const invoiceHandlers = [
  http.get(INVOICES, ({ params, request }) => {
    const resolved = resolve(params, "office.invoice.read");
    if ("response" in resolved) return resolved.response;
    const query = ListInvoicesQuerySchema.safeParse(searchParams(request));
    if (!query.success) return validationErrorResponse(query.error);
    const { context } = resolved;
    const { search, status, clientId, templateId, fileId, from, to, sort, order, page, pageSize } = query.data;
    const needle = search?.toLowerCase();
    let items = currentMockControls().empty
      ? []
      : getInvoicesState(context).invoices.map((i) => toListItem(context, i));
    items = items.filter(
      (i) =>
        (!needle ||
          [i.draftNumber, i.issuedNumber, i.billedTo].some((v) => v?.toLowerCase().includes(needle))) &&
        (!status || i.status === status) &&
        (!clientId || i.clientId === clientId) &&
        (!templateId || i.templateId === templateId) &&
        (!fileId || i.fileId === fileId) &&
        (!from || (i.issueDate !== null && i.issueDate >= from)) &&
        (!to || (i.issueDate !== null && i.issueDate <= to)),
    );
    items.sort((a, b) => (order === "asc" ? 1 : -1) * compare(a, b, sort));
    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.post(INVOICES, async ({ params, request }) => {
    const general = resolve(params, "office.invoice.general.create");
    const resolved =
      "response" in general && general.response.status === 403
        ? resolve(params, "office.invoice.file.create")
        : general;
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const body = CreateInvoiceRequestSchema.safeParse(json.body);
    if (!body.success) return validationErrorResponse(body.error);
    const { context } = resolved;
    const template = getInvoiceTemplateState(context.db, context.officeId).templates.find(
      (t) => t.id === body.data.templateId,
    );
    if (!template) {
      return errorResponse(404, "INVOICE_TEMPLATE_NOT_FOUND", "Template not found");
    }
    const key = invoicePermission(template.kind, "create");
    if (!allowed(context, key)) return forbidden(key);
    const needsFile = template.kind === "file";
    if (needsFile !== Boolean(body.data.fileId)) {
      return invalidFileId(
        needsFile ? "A file invoice needs a file" : "Only a file template takes a file",
      );
    }
    if (needsFile && !getEnabledOfficeModuleKeys(context.db, context.tenantId, context.officeId).includes("ops_files")) {
      return errorResponse(403, "MODULE_NOT_ENABLED", "The ops_files module is not enabled for this office");
    }
    if (template.latestVersionNo === 0 || template.status !== "active") {
      return errorResponse(409, "INVOICE_TEMPLATE_NOT_PUBLISHED", "This template has no published version");
    }
    let clientId = body.data.clientId ?? null;
    const file = body.data.fileId ? findInvoiceFile(context, body.data.fileId) : null;
    if (file === undefined) return fileNotFound();
    if (file) {
      const refused = fileBillableError(file);
      if (refused) return refused;
      if (file.clientId) {
        // Left out, the file's client is taken; a typed recipient is not a client.
        clientId ??= body.data.recipientName ? null : file.clientId;
        const mismatch = fileClientError(file, clientId);
        if (mismatch) return mismatch;
      }
    }
    if (clientId) {
      const failed = clientError(context, clientId);
      if (failed) return failed;
    }
    const invoice = newDraft(
      context,
      template,
      { clientId, recipientName: body.data.recipientName ?? null },
      file?.id ?? null,
    );
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceDto(context, invoice), { status: 201 });
  }),

  http.get(INVOICE, ({ params }) => {
    const resolved = resolveInvoice(params, "office.invoice.read");
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(toInvoiceDto(resolved.context, resolved.invoice));
  }),

  http.put(INVOICE, async ({ params, request }) => {
    const resolved = resolveForAction(params, "update");
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const body = UpdateInvoiceRequestSchema.safeParse(json.body);
    if (!body.success) return validationErrorResponse(body.error);
    const { context, invoice } = resolved;
    if (invoice.status !== "draft") return notDraft();
    if (body.data.lockVersion !== invoice.lockVersion) return staleLock();
    const applied = applyUpdate(context, invoice, body.data);
    if ("response" in applied) return applied.response;
    Object.assign(invoice, applied.next, { lockVersion: invoice.lockVersion + 1, updatedAt: nowIso() });
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceDto(context, invoice));
  }),

  http.post(`${INVOICE}/preview`, async ({ params, request }) => {
    const resolved = resolveInvoice(params, "office.invoice.read");
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const body = UpdateInvoiceRequestSchema.safeParse(json.body);
    if (!body.success) return validationErrorResponse(body.error);
    const update = invoicePermission(resolved.invoice.kind, "update");
    if (body.data.clientId !== resolved.invoice.clientId && !allowed(resolved.context, update)) {
      return forbidden(update);
    }
    const applied = applyUpdate(resolved.context, resolved.invoice, body.data);
    if ("response" in applied) return applied.response;
    return HttpResponse.json(computeInvoice(resolved.context, applied.next));
  }),

  http.get(`${INVOICE}/template-upgrade`, ({ params }) => {
    const resolved = resolveForAction(params, "update");
    if ("response" in resolved) return resolved.response;
    const upgrade = buildUpgrade(resolved.context, resolved.invoice);
    if ("response" in upgrade) return upgrade.response;
    const { next, differences, versionId } = upgrade;
    return HttpResponse.json({
      versionId,
      versionNo: next.templateVersionNo,
      document: next.document,
      ...computeInvoice(resolved.context, next),
      differences,
    });
  }),

  http.post(`${INVOICE}/template-upgrade`, async ({ params, request }) => {
    const resolved = resolveForAction(params, "update");
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const body = ApplyInvoiceTemplateUpgradeRequestSchema.safeParse(json.body);
    if (!body.success) return validationErrorResponse(body.error);
    const { context, invoice } = resolved;
    const upgrade = buildUpgrade(context, invoice);
    if ("response" in upgrade) return upgrade.response;
    if (body.data.lockVersion !== invoice.lockVersion) return staleLock();
    Object.assign(invoice, upgrade.next, { lockVersion: invoice.lockVersion + 1, updatedAt: nowIso() });
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceDto(context, invoice));
  }),

  ...createInvoiceLifecycleHandlers({
    invoicePath: INVOICE,
    resolveInvoice,
    resolveForAction,
    allowed,
    forbidden,
    notDraft,
    staleLock,
  }),
];

function buildUpgrade(context: InvoiceContext, invoice: StoredInvoice) {
  if (invoice.status !== "draft") return { response: notDraft() };
  const template = getInvoiceTemplateState(context.db, context.officeId).templates.find(
    (t) => t.id === invoice.templateId,
  );
  const versionNo = template?.latestVersionNo ?? 0;
  const version = templateVersion(context, invoice.templateId, versionNo);
  if (!version || versionNo <= invoice.templateVersionNo) {
    return { response: errorResponse(409, "CONFLICT", "This invoice already uses the latest version") };
  }
  const { document, differences } = upgradeInvoiceDocument(invoice.document, version.document);
  return {
    next: { ...invoice, document, templateVersionNo: versionNo },
    differences,
    versionId: version.id,
  };
}
