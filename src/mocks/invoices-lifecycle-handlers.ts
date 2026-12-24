import { HttpResponse, http } from "msw";
import {
  CreateInvoiceRevisionRequestSchema,
  InvoicePdfQuerySchema,
  IssueInvoiceRequestSchema,
  PreviewInvoiceRevisionRequestSchema,
  VoidInvoiceRequestSchema,
  type PreviewInvoiceRevisionRequest,
} from "@/contracts/qrew1/invoices";
import { uuidV7 } from "@/lib/uuid-v7";
import { usesFileValues } from "@/lib/invoice-file-values";
import { notifyMockDbChanged } from "./db";
import { todayDateString } from "./finances-state";
import { errorResponse, validationErrorResponse } from "./http";
import { classifyInvoiceChanges } from "./invoices-changes";
import { buildMinimalPdfBytes, pdfAttachmentHeader, safePdfFilename } from "./invoices-pdf";
import {
  applyRevisionRequest,
  assertDueDateResponse,
  deepEqual,
  describeRevisionDifferences,
  formulaErrorResponse,
  frozenValues,
  negativeTotalResponse,
  postInvoiceToLedger,
  resolveActorMembershipId,
  takeIssuedNumber,
} from "./invoices-revisions";
import { fileClientError, fileValuesRefused, invoiceFile } from "./invoices-file";
import { invoicePermission, type InvoiceAction } from "./invoices-permissions";
import {
  computeInvoice,
  toInvoiceDto,
  type InvoiceContext,
  type StoredInvoice,
} from "./invoices-state";
import { getInvoiceTemplateState } from "./invoice-template-state";
import { nowIso, parseJsonBody } from "./office-state";

export interface InvoiceLifecycleDeps {
  readonly invoicePath: string;
  readonly resolveInvoice: (
    params: Record<string, unknown>,
    permission: string,
  ) => { context: InvoiceContext; invoice: StoredInvoice } | { response: Response };
  /** As `resolveInvoice`, demanding the key of the invoice's own kind. */
  readonly resolveForAction: (
    params: Record<string, unknown>,
    action: InvoiceAction,
  ) => { context: InvoiceContext; invoice: StoredInvoice } | { response: Response };
  readonly allowed: (context: InvoiceContext, permission: string) => boolean;
  readonly forbidden: (permission: string) => Response;
  readonly notDraft: () => Response;
  readonly staleLock: () => Response;
}

export function createInvoiceLifecycleHandlers(deps: InvoiceLifecycleDeps) {
  const { invoicePath: INVOICE, resolveInvoice, resolveForAction, allowed, forbidden, notDraft, staleLock } = deps;

  function prepareRevision(
    context: InvoiceContext,
    invoice: StoredInvoice,
    request: PreviewInvoiceRevisionRequest,
  ) {
    if (invoice.status !== "issued") {
      return { response: errorResponse(409, "INVOICE_NOT_ISSUED", "Only an issued invoice can be revised") };
    }
    if (request.lockVersion !== invoice.lockVersion) return { response: staleLock() };

    const applied = applyRevisionRequest(invoice, request);
    if ("response" in applied) return applied;

    const changes = classifyInvoiceChanges(invoice.document, applied.next.document);
    if (changes.lockedRowId) {
      return { response: errorResponse(422, "INVOICE_ROW_LOCKED", "A locked row's values cannot change") };
    }
    if (changes.keys.length > 0) {
      const structure = invoicePermission(invoice.kind, "reviseStructure");
      if (!allowed(context, structure)) return { response: forbidden(structure) };
      const missing = changes.keys.find((key) => !allowed(context, key));
      if (missing) return { response: forbidden(missing) };
    }

    if (invoice.kind !== "file" && usesFileValues(changes.document)) {
      return { response: fileValuesRefused() };
    }

    const next: StoredInvoice = { ...applied.next, document: changes.document };
    const frozen =
      request.refreshHeader || !invoice.computedSnapshot
        ? undefined
        : frozenValues(invoice.document, next.document, invoice.computedSnapshot);
    return { next, result: computeInvoice(context, next, frozen) };
  }

  return [
    http.post(`${INVOICE}/issue`, async ({ params, request }) => {
      const resolved = resolveForAction(params, "issue");
      if ("response" in resolved) return resolved.response;
      const json = await parseJsonBody(request);
      if ("response" in json) return json.response;
      const body = IssueInvoiceRequestSchema.safeParse(json.body);
      if (!body.success) return validationErrorResponse(body.error);
      const { context, invoice } = resolved;
      if (invoice.status !== "draft") return notDraft();
      if (body.data.lockVersion !== invoice.lockVersion) return staleLock();

      const today = todayDateString();
      const issueDate = body.data.issueDate ?? today;
      if (issueDate > today) {
        return errorResponse(422, "VALIDATION_ERROR", "Request validation failed", [
          { field: "issueDate", message: "The issue date cannot be in the future" },
        ]);
      }
      const dueError = assertDueDateResponse(issueDate, invoice.dueDate);
      if (dueError) return dueError;
      // The file may have moved to another client since the draft was made.
      const file = invoiceFile(context, invoice);
      const mismatch = file && fileClientError(file, invoice.clientId);
      if (mismatch) return mismatch;

      const dated: StoredInvoice = { ...invoice, issueDate };
      const precheck = computeInvoice(context, dated);
      if (!precheck.computed) return formulaErrorResponse(precheck.problems);

      const template = getInvoiceTemplateState(context.db, context.officeId).templates.find(
        (t) => t.id === invoice.templateId,
      );
      if (!template) return errorResponse(500, "INTERNAL_ERROR", "An invoice has no template");

      const issuedNumber = takeIssuedNumber(context, template, issueDate);
      const finalResult = computeInvoice(context, { ...dated, issuedNumber });
      if (!finalResult.computed) return formulaErrorResponse(finalResult.problems);
      if (finalResult.computed.totalMinor < 0) return negativeTotalResponse();

      const now = nowIso();
      const actorId = resolveActorMembershipId(context);
      Object.assign(invoice, {
        status: "issued",
        issuedNumber,
        issueDate,
        computedSnapshot: finalResult.computed,
        totalMinor: finalResult.computed.totalMinor,
        lockVersion: invoice.lockVersion + 1,
        updatedAt: now,
      });
      invoice.revisions.push({
        id: uuidV7(),
        invoiceId: invoice.id,
        revisionNo: 0,
        document: structuredClone(invoice.document),
        computedSnapshot: finalResult.computed,
        totalMinor: finalResult.computed.totalMinor,
        reason: null,
        authorId: actorId,
        createdAt: now,
      });
      postInvoiceToLedger(context, {
        currency: invoice.currency,
        documentType: invoice.documentType,
        kind: "charge",
        clientId: invoice.clientId,
        invoiceId: invoice.id,
        totalMinor: finalResult.computed.totalMinor,
        occurredOn: issueDate,
      });
      notifyMockDbChanged();
      return HttpResponse.json({ ...toInvoiceDto(context, invoice), formulaWarnings: finalResult.formulaWarnings });
    }),

    http.post(`${INVOICE}/void`, async ({ params, request }) => {
      const resolved = resolveForAction(params, "void");
      if ("response" in resolved) return resolved.response;
      const json = await parseJsonBody(request);
      if ("response" in json) return json.response;
      const body = VoidInvoiceRequestSchema.safeParse(json.body);
      if (!body.success) return validationErrorResponse(body.error);
      const { context, invoice } = resolved;
      if (invoice.status === "void") {
        return errorResponse(409, "INVOICE_ALREADY_VOID", "This invoice is already void");
      }
      if (body.data.lockVersion !== invoice.lockVersion) return staleLock();

      const wasIssued = invoice.status === "issued";
      const snapshot = invoice.computedSnapshot ?? computeInvoice(context, invoice).computed;
      const now = nowIso();
      const actorId = resolveActorMembershipId(context);
      Object.assign(invoice, {
        status: "void",
        voidReason: body.data.reason,
        voidedAt: now,
        voidedBy: actorId,
        computedSnapshot: snapshot,
        totalMinor: snapshot?.totalMinor ?? (invoice.fileId ? 0 : invoice.totalMinor),
        lockVersion: invoice.lockVersion + 1,
        updatedAt: now,
      });
      if (wasIssued) {
        postInvoiceToLedger(context, {
        currency: invoice.currency,
        documentType: invoice.documentType,
          kind: "charge_reversal",
          clientId: invoice.clientId,
          invoiceId: invoice.id,
          totalMinor: invoice.totalMinor,
          occurredOn: todayDateString(),
          reason: body.data.reason,
        });
      }
      notifyMockDbChanged();
      return HttpResponse.json(toInvoiceDto(context, invoice));
    }),

    http.post(`${INVOICE}/revisions/preview`, async ({ params, request }) => {
      const resolved = resolveForAction(params, "reviseValues");
      if ("response" in resolved) return resolved.response;
      const json = await parseJsonBody(request);
      if ("response" in json) return json.response;
      const body = PreviewInvoiceRevisionRequestSchema.safeParse(json.body);
      if (!body.success) return validationErrorResponse(body.error);
      const { invoice } = resolved;
      const prep = prepareRevision(resolved.context, invoice, body.data);
      if ("response" in prep) return prep.response;
      const { next, result } = prep;
      const differences = describeRevisionDifferences(
        invoice,
        next,
        { document: invoice.document, headerValues: invoice.headerValues, computed: invoice.computedSnapshot },
        { document: next.document, headerValues: next.headerValues, computed: result.computed },
      );
      return HttpResponse.json({ ...result, differences });
    }),

    http.post(`${INVOICE}/revisions`, async ({ params, request }) => {
      const resolved = resolveForAction(params, "reviseValues");
      if ("response" in resolved) return resolved.response;
      const json = await parseJsonBody(request);
      if ("response" in json) return json.response;
      const body = CreateInvoiceRevisionRequestSchema.safeParse(json.body);
      if (!body.success) return validationErrorResponse(body.error);
      const { context, invoice } = resolved;
      const prep = prepareRevision(context, invoice, body.data);
      if ("response" in prep) return prep.response;
      const { next, result } = prep;
      if (!result.computed) return formulaErrorResponse(result.problems);
      if (result.computed.totalMinor < 0) return negativeTotalResponse();

      const editableOf = (i: StoredInvoice) => ({
        document: i.document,
        headerValues: i.headerValues,
        recipientName: i.recipientName,
        dueDate: i.dueDate,
        paymentTerms: i.paymentTerms,
        exchangeRate: i.exchangeRate,
      });
      if (
        deepEqual(editableOf(invoice), editableOf(next)) &&
        deepEqual(invoice.computedSnapshot, JSON.parse(JSON.stringify(result.computed)))
      ) {
        return errorResponse(409, "INVOICE_REVISION_NO_CHANGES", "Nothing was changed");
      }

      const previousTotalMinor = invoice.totalMinor;
      const revisionNo = invoice.revisionNo + 1;
      const now = nowIso();
      Object.assign(invoice, {
        document: next.document,
        headerValues: next.headerValues,
        recipientName: next.recipientName,
        dueDate: next.dueDate,
        paymentTerms: next.paymentTerms,
        exchangeRate: next.exchangeRate,
        computedSnapshot: result.computed,
        totalMinor: result.computed.totalMinor,
        revisionNo,
        lockVersion: invoice.lockVersion + 1,
        updatedAt: now,
      });
      invoice.revisions.push({
        id: uuidV7(),
        invoiceId: invoice.id,
        revisionNo,
        document: structuredClone(invoice.document),
        computedSnapshot: result.computed,
        totalMinor: result.computed.totalMinor,
        reason: body.data.reason,
        authorId: resolveActorMembershipId(context),
        createdAt: now,
      });
      if (result.computed.totalMinor !== previousTotalMinor) {
        const occurredOn = todayDateString();
        postInvoiceToLedger(context, {
        currency: invoice.currency,
        documentType: invoice.documentType,
          kind: "charge_reversal",
          clientId: invoice.clientId,
          invoiceId: invoice.id,
          totalMinor: previousTotalMinor,
          occurredOn,
          reason: body.data.reason,
        });
        postInvoiceToLedger(context, {
        currency: invoice.currency,
        documentType: invoice.documentType,
          kind: "charge",
          clientId: invoice.clientId,
          invoiceId: invoice.id,
          totalMinor: result.computed.totalMinor,
          occurredOn,
          reason: body.data.reason,
        });
      }
      notifyMockDbChanged();
      return HttpResponse.json({ ...toInvoiceDto(context, invoice), formulaWarnings: result.formulaWarnings }, { status: 201 });
    }),

    http.get(`${INVOICE}/revisions`, ({ params }) => {
      const resolved = resolveInvoice(params, "office.invoice.read");
      if ("response" in resolved) return resolved.response;
      const items = [...resolved.invoice.revisions]
        .sort((a, b) => a.revisionNo - b.revisionNo)
        .map(({ id, invoiceId, revisionNo, reason, totalMinor, authorId, createdAt }) => ({
          id,
          invoiceId,
          revisionNo,
          reason,
          totalMinor,
          authorId,
          createdAt,
        }));
      return HttpResponse.json({ items });
    }),

    http.get(`${INVOICE}/revisions/:revisionNo`, ({ params }) => {
      const resolved = resolveInvoice(params, "office.invoice.read");
      if ("response" in resolved) return resolved.response;
      const revisionNo = Number(params.revisionNo);
      if (!Number.isInteger(revisionNo) || revisionNo < 0) {
        return errorResponse(422, "VALIDATION_ERROR", "Invalid revision number");
      }
      const rev = resolved.invoice.revisions.find((r) => r.revisionNo === revisionNo);
      if (!rev) {
        return errorResponse(404, "INVOICE_REVISION_NOT_FOUND", "The invoice has no such revision");
      }
      return HttpResponse.json({
        id: rev.id,
        invoiceId: rev.invoiceId,
        revisionNo: rev.revisionNo,
        reason: rev.reason,
        totalMinor: rev.totalMinor,
        authorId: rev.authorId,
        createdAt: rev.createdAt,
        document: rev.document,
        computed: rev.computedSnapshot,
      });
    }),

    http.get(`${INVOICE}/pdf`, ({ params, request }) => {
      const resolved = resolveInvoice(params, "office.invoice.export");
      if ("response" in resolved) return resolved.response;
      const query = InvoicePdfQuerySchema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams.entries()),
      );
      if (!query.success) return validationErrorResponse(query.error);

      const { context, invoice } = resolved;
      let computed = invoice.computedSnapshot;
      if (query.data.revision !== undefined) {
        const rev = invoice.revisions.find((r) => r.revisionNo === query.data.revision);
        if (!rev) {
          return errorResponse(404, "INVOICE_REVISION_NOT_FOUND", "The invoice has no such revision");
        }
        computed = rev.computedSnapshot;
      } else if (!computed) {
        if (invoice.status === "void") {
          return errorResponse(
            409,
            "INVOICE_NOT_PRINTABLE",
            "This draft was voided with formula errors, so there is nothing to print",
          );
        }
        const draftResult = computeInvoice(context, invoice);
        if (!draftResult.computed) return formulaErrorResponse(draftResult.problems);
        computed = draftResult.computed;
      }

      const number = invoice.issuedNumber ?? invoice.draftNumber;
      const filename = safePdfFilename(number);
      const bytes = buildMinimalPdfBytes(number, computed.billedTo);
      return new HttpResponse(new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": pdfAttachmentHeader(filename),
          "Cache-Control": "private, no-store",
        },
      });
    }),
  ];
}
