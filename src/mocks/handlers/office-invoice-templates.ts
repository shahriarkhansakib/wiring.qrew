/**
 * `/api/v1/tenants/{tenantId}/offices/{officeId}/invoice-templates` (`qrew1/invoices.ts`),
 * with the rules of Qrew's `InvoiceTemplatesService`. Permission keys are not enforced (#3).
 */
import { HttpResponse, http } from "msw";
import {
  AVAILABLE_INVOICE_KINDS,
  CreateInvoiceTemplateRequestSchema,
  DEFAULT_INVOICE_NUMBERING,
  numberFormatNeedsFileNo,
  parseNumberFormat,
  PublishInvoiceTemplateRequestSchema,
  renderNumber,
  UpdateInvoiceNumberingRequestSchema,
  UpdateInvoiceTemplateDraftRequestSchema,
  UpdateInvoiceTemplateRequestSchema,
  type InvoiceDocument,
  type InvoiceKind,
  type InvoiceNumbering,
} from "@/contracts";
import { usesFileValues } from "@/lib/invoice-file-values";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  blankInvoiceDocument,
  copyInvoiceDocument,
  numberingsConflict,
  problemPath,
} from "../invoice-template-documents";
import {
  getInvoiceTemplateState,
  templateProblems,
  toTemplateDto,
  toTemplateListItem,
  type InvoiceTemplateMockState,
  type MockInvoiceTemplate,
} from "../invoice-template-state";
import { storedCurrency } from "../finances-state";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { newUuidV7, nowIso, parseJsonBody } from "../office-state";

const BASE = "*/api/v1/tenants/:tenantId/offices/:officeId/invoice-templates";
const ITEM = `${BASE}/:templateId`;

type Params = Record<string, unknown>;

function resolveState(params: Params) {
  const db = getMockDb();
  const resolved = resolveTenantAndOffice(db, params);
  if ("response" in resolved) return resolved;
  return { state: getInvoiceTemplateState(db, resolved.officeRecord.id) };
}

function resolveTemplate(params: Params) {
  const resolved = resolveState(params);
  if ("response" in resolved) return resolved;
  const id = String(params.templateId).toLowerCase();
  const template = resolved.state.templates.find((t) => t.id.toLowerCase() === id);
  if (!template) {
    return {
      response: errorResponse(404, "INVOICE_TEMPLATE_NOT_FOUND", "Invoice template was not found"),
    };
  }
  return { state: resolved.state, template };
}

function archivedResponse() {
  return errorResponse(409, "RECORD_ARCHIVED", "This invoice template is archived");
}

function staleResponse() {
  return errorResponse(
    409,
    "STALE_LOCK_VERSION",
    "The draft changed since you loaded it. Reload and try again",
  );
}

/** Numbers are unique per office, so no other template, archived or not, may print the same. */
function codeOrNumberConflict(
  state: InvoiceTemplateMockState,
  candidate: { id: string | null; code: string; numbering: InvoiceNumbering },
) {
  const others = state.templates.filter((t) => t.id !== candidate.id);
  if (others.some((t) => t.code.toLowerCase() === candidate.code.toLowerCase())) {
    return errorResponse(409, "TEMPLATE_CODE_TAKEN", "Another template already uses this code");
  }
  const clash = others.find((t) => numberingsConflict(candidate, t));
  if (!clash) return null;
  return errorResponse(
    409,
    "INVOICE_NUMBER_FORMAT_CONFLICT",
    `These number formats could print the same numbers as template ${clash.code}`,
  );
}

function fileValuesRefused(kind: InvoiceKind, document: InvoiceDocument): Response | null {
  if (kind === "file" || !usesFileValues(document)) return null;
  return errorResponse(422, "VALIDATION_ERROR", "Only a file template can read file values or expenses", [
    { field: "document", message: "Remove the file cells and EXP_ tokens" },
  ]);
}

function save(template: MockInvoiceTemplate, patch: Partial<MockInvoiceTemplate>) {
  Object.assign(template, patch, { updatedAt: nowIso() });
  notifyMockDbChanged();
}

export const officeInvoiceTemplateHandlers = [
  http.get(BASE, ({ params }) => {
    const resolved = resolveState(params);
    if ("response" in resolved) return resolved.response;
    const templates = currentMockControls().empty ? [] : resolved.state.templates;
    return HttpResponse.json({ items: templates.map((t) => toTemplateListItem(resolved.state, t)) });
  }),

  http.post(BASE, async ({ params, request }) => {
    const resolved = resolveState(params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = CreateInvoiceTemplateRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const body = parsed.data;

    if (!(AVAILABLE_INVOICE_KINDS as readonly InvoiceKind[]).includes(body.kind)) {
      return errorResponse(422, "VALIDATION_ERROR", "Only general and file templates can be created for now", [
        { field: "kind", message: `${body.kind} templates are not available yet` },
      ]);
    }
    const { state } = resolved;
    const source = body.sourceTemplateId
      ? state.templates.find((t) => t.id === body.sourceTemplateId)
      : null;
    if (source === undefined) {
      return errorResponse(404, "INVOICE_TEMPLATE_NOT_FOUND", "Invoice template was not found");
    }
    const refused = source && fileValuesRefused(body.kind, source.document);
    if (refused) return refused;
    // A copy gets the default formats: the source's own could print the source's numbers.
    const conflict = codeOrNumberConflict(state, {
      id: null,
      code: body.code,
      numbering: DEFAULT_INVOICE_NUMBERING,
    });
    if (conflict) return conflict;

    const now = nowIso();
    const created: MockInvoiceTemplate = {
      id: newUuidV7(),
      kind: body.kind,
      name: body.name,
      code: body.code,
      description: body.description ?? source?.description ?? "",
      status: "active",
      isDefault: false,
      documentType: body.documentType ?? source?.documentType ?? "bill",
      currency: body.currency
        ? storedCurrency(body.currency, state.officeCurrency())
        : (source?.currency ?? null),
      numberSeriesId: null,
      latestVersionNo: 0,
      lockVersion: 0,
      createdAt: now,
      updatedAt: now,
      document: source ? copyInvoiceDocument(source.document) : blankInvoiceDocument(),
      numbering: structuredClone(DEFAULT_INVOICE_NUMBERING),
      defaultPaymentTerms: source?.defaultPaymentTerms ?? null,
      defaultDueDays: source?.defaultDueDays ?? null,
    };
    state.templates.push(created);
    notifyMockDbChanged();
    return HttpResponse.json(toTemplateDto(state, created), { status: 201 });
  }),

  http.get(ITEM, ({ params }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(toTemplateDto(resolved.state, resolved.template));
  }),

  http.patch(ITEM, async ({ params, request }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateInvoiceTemplateRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const body = parsed.data;
    const { state, template } = resolved;

    if (body.isDefault) {
      if (template.status === "archived") return archivedResponse();
      if (template.latestVersionNo === 0) {
        return errorResponse(
          409,
          "TEMPLATE_NOT_PUBLISHED",
          "Publish the template before making it the default",
        );
      }
    }
    if (body.code !== undefined && body.code !== template.code) {
      const conflict = codeOrNumberConflict(state, {
        id: template.id,
        code: body.code,
        numbering: template.numbering,
      });
      if (conflict) return conflict;
    }
    if (body.isDefault) {
      for (const other of state.templates) {
        const sameUse = other.kind === template.kind && other.documentType === template.documentType;
        if (sameUse && other.id !== template.id) other.isDefault = false;
      }
    }
    const currency =
      body.currency === undefined
        ? template.currency
        : storedCurrency(body.currency, state.officeCurrency());
    const retyped = body.documentType !== undefined && body.documentType !== template.documentType;
    if ((retyped || currency !== template.currency) && state.usedTemplateIds.has(template.id)) {
      const what = retyped ? "type (bill or estimate)" : "currency";
      return errorResponse(
        409,
        "TEMPLATE_HAS_INVOICES",
        `The ${what} cannot change: this template already has invoices`,
      );
    }
    const patch = {
      ...Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)),
      currency,
    };
    save(template, patch);
    return HttpResponse.json(toTemplateDto(resolved.state, template));
  }),

  http.put(`${ITEM}/draft`, async ({ params, request }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateInvoiceTemplateDraftRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const { template } = resolved;

    if (template.status === "archived") return archivedResponse();
    if (parsed.data.lockVersion !== template.lockVersion) return staleResponse();
    const refused = fileValuesRefused(template.kind, parsed.data.document);
    if (refused) return refused;
    if (JSON.stringify(parsed.data.document) !== JSON.stringify(template.document)) {
      save(template, { document: parsed.data.document, lockVersion: template.lockVersion + 1 });
    }
    return HttpResponse.json(toTemplateDto(resolved.state, template));
  }),

  http.post(`${ITEM}/publish`, async ({ params, request }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = PublishInvoiceTemplateRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const { state, template } = resolved;

    if (template.status === "archived") return archivedResponse();
    if (parsed.data.lockVersion !== template.lockVersion) return staleResponse();
    const problems = templateProblems(template.kind, template.document);
    if (problems.length > 0) {
      return errorResponse(
        422,
        "VALIDATION_ERROR",
        "Fix the problems in the draft before publishing",
        problems.map((p) => ({ field: problemPath(p.location), message: p.message, code: p.code })),
      );
    }
    const latest = state.versions.find(
      (v) => v.templateId === template.id && v.versionNo === template.latestVersionNo,
    );
    if (latest && JSON.stringify(latest.document) === JSON.stringify(template.document)) {
      return errorResponse(409, "NOTHING_TO_PUBLISH", "The draft has not changed");
    }
    const version = {
      id: newUuidV7(),
      templateId: template.id,
      versionNo: template.latestVersionNo + 1,
      note: parsed.data.note ?? null,
      publishedBy: null,
      publishedAt: nowIso(),
      document: structuredClone(template.document),
    };
    state.versions.push(version);
    const hasDefault = state.templates.some(
      (t) => t.kind === template.kind && t.documentType === template.documentType && t.isDefault,
    );
    save(template, {
      latestVersionNo: version.versionNo,
      ...(hasDefault ? {} : { isDefault: true }),
    });
    return HttpResponse.json(version, { status: 201 });
  }),

  http.get(`${ITEM}/versions`, ({ params }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    const items = currentMockControls().empty
      ? []
      : resolved.state.versions
          .filter((v) => v.templateId === resolved.template.id)
          .sort((a, b) => b.versionNo - a.versionNo)
          .map((v) => ({
            id: v.id,
            templateId: v.templateId,
            versionNo: v.versionNo,
            note: v.note,
            publishedBy: v.publishedBy,
            publishedAt: v.publishedAt,
          }));
    return HttpResponse.json({ items });
  }),

  http.get(`${ITEM}/versions/:versionNo`, ({ params }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    const version = resolved.state.versions.find(
      (v) => v.templateId === resolved.template.id && v.versionNo === Number(params.versionNo),
    );
    if (!version) {
      return errorResponse(404, "INVOICE_TEMPLATE_VERSION_NOT_FOUND", "Version was not found");
    }
    return HttpResponse.json(version);
  }),

  http.put(`${ITEM}/numbering`, async ({ params, request }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = UpdateInvoiceNumberingRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);
    const { state, template } = resolved;

    for (const series of ["draft", "issued"] as const) {
      const format = parseNumberFormat(parsed.data[series].format);
      if (template.kind !== "file" && format.ok && numberFormatNeedsFileNo(format.parts)) {
        return errorResponse(422, "VALIDATION_ERROR", "{FILE_NO} is only for file templates", [
          { field: `${series}.format`, message: "{FILE_NO} is only for file templates" },
        ]);
      }
    }
    const conflict = codeOrNumberConflict(state, {
      id: template.id,
      code: template.code,
      numbering: parsed.data,
    });
    if (conflict) return conflict;
    save(template, { numbering: parsed.data });
    return HttpResponse.json(toTemplateDto(resolved.state, template));
  }),

  // The mock issues no invoices, so the next sequence is always 1. Nothing is consumed.
  http.get(`${ITEM}/numbering/preview`, ({ params }) => {
    const resolved = resolveTemplate(params);
    if ("response" in resolved) return resolved.response;
    const { template } = resolved;
    const next = (series: keyof InvoiceNumbering) => {
      const format = parseNumberFormat(template.numbering[series].format);
      return format.ok
        ? renderNumber(format.parts, {
            seq: 1,
            now: new Date(),
            prefix: template.code,
            // A sample: the real value is the number of the invoice's file.
            ...(template.kind === "file" ? { fileNo: "FILE-0001" } : {}),
          })
        : "";
    };
    return HttpResponse.json({ draft: next("draft"), issued: next("issued") });
  }),

  // Archiving also clears the default. Repeating either call changes nothing.
  ...(["archive", "restore"] as const).map((action) =>
    http.post(`${ITEM}/${action}`, ({ params }) => {
      const resolved = resolveTemplate(params);
      if ("response" in resolved) return resolved.response;
      const { template } = resolved;
      const status = action === "archive" ? "archived" : "active";
      if (template.status !== status) {
        save(template, { status, ...(status === "archived" ? { isDefault: false } : {}) });
      }
      return HttpResponse.json(toTemplateDto(resolved.state, template));
    }),
  ),
];
