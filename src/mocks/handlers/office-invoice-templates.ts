import { HttpResponse, http } from "msw";
import {
  ArchiveInvoiceTemplateRequestSchema,
  CreateInvoiceTemplateRequestSchema,
  OFFICE_ERROR_CODES as CODES,
  UpdateInvoiceTemplateRequestSchema,
} from "@/contracts";
import type { InvoiceTemplate } from "@/lib/types";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { deriveCurrencySymbol } from "../office-config-helpers";
import {
  ensureSingleDefaultForOffice,
  resolveInvoiceTemplate,
  toInvoiceTemplateDto,
  validateTemplateFormulas,
} from "../office-invoice-template-helpers";
import { parseJsonBody, resolveOffice } from "../office-state";

const BASE = "*/api/v1/offices/:officeId/invoice-templates";
const RESOURCES_PATH = `${BASE}/resources`;
const ITEM_PATH = `${BASE}/:templateId`;
const DUPLICATE_PATH = `${ITEM_PATH}/duplicate`;
const SET_DEFAULT_PATH = `${ITEM_PATH}/set-default`;
const ARCHIVE_PATH = `${ITEM_PATH}/archive`;

export const officeInvoiceTemplateHandlers = [
  http.get(BASE, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    if (currentMockControls().empty) return HttpResponse.json([]);

    const list = db.getInvoiceTemplates(resolved.state.officeId).map(toInvoiceTemplateDto);
    return HttpResponse.json(list);
  }),

  http.get(RESOURCES_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    if (currentMockControls().empty) {
      return HttpResponse.json({ catalog: [], operationalFiles: [] });
    }

    return HttpResponse.json({
      catalog: db.getPremadeDeliverables(),
      operationalFiles: db.getOperationalFiles(resolved.state.officeId),
    });
  }),

  http.post(BASE, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;
    const officeId = resolved.state.officeId;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateInvoiceTemplateRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.status === "Archived" && parsedBody.data.isDefault) {
      return errorResponse(
        409,
        CODES.recordArchived,
        "Archived templates cannot be set as the office default"
      );
    }

    const existingActive = db
      .getInvoiceTemplates(officeId)
      .filter((t) => t.status !== "Archived");
    const shouldBeDefault =
      parsedBody.data.status !== "Archived" &&
      (Boolean(parsedBody.data.isDefault) || existingActive.length === 0);

    const officeCurrency = resolved.state.currency;
    const officeCurrencySymbol = deriveCurrencySymbol(officeCurrency);

    const candidate: InvoiceTemplate = {
      id: "preview",
      officeId,
      tenantId: "",
      name: parsedBody.data.name,
      code: parsedBody.data.code || "TMP-01",
      status: parsedBody.data.status ?? "Active",
      isDefault: shouldBeDefault,
      currency: officeCurrency,
      currencySymbol: officeCurrencySymbol,
      createdAt: "",
      updatedAt: "",
      headerFields: parsedBody.data.headerFields,
      headerGrid: parsedBody.data.headerGrid,
      globalConstants: parsedBody.data.globalConstants ?? {
        BASE_VAT: 0.15,
        PORT_SURCHARGE: 0.05,
        DOLLAR_RATE: 120.5,
      },
      localConstants: parsedBody.data.localConstants ?? { SETUP_FEE: 250.0 },
      sections: parsedBody.data.sections ?? [
        {
          id: "sec_1",
          title: "Section 1: General Deliverables",
          rows: [{ id: "r1", token: "ITEM_1", name: "Primary Operational Service", equation: "1000.00" }],
          subtotal: { token: "SEC1_TOTAL", label: "Section Total", equation: "= ITEM_1" },
        },
      ],
      grandTotal: parsedBody.data.grandTotal ?? {
        token: "GRAND_TOTAL",
        label: "*** GRAND TOTAL (Balance Due)",
        equation: "= SEC1_TOTAL * (1 + BASE_VAT)",
      },
    };

    const formulaErrors = validateTemplateFormulas(candidate);
    if (formulaErrors.length > 0) {
      return errorResponse(422, CODES.validationError, formulaErrors[0].message, formulaErrors);
    }

    const created = db.createInvoiceTemplate(officeId, {
      ...parsedBody.data,
      currency: officeCurrency,
      currencySymbol: officeCurrencySymbol,
      isDefault: shouldBeDefault,
    });
    ensureSingleDefaultForOffice(db, officeId, shouldBeDefault ? created.id : undefined);
    const refreshed = db.getInvoiceTemplateById(created.id) ?? created;
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceTemplateDto(refreshed), { status: 201 });
  }),

  http.patch(ITEM_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveInvoiceTemplate(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeId, template } = resolved;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateInvoiceTemplateRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (template.status === "Archived") {
      return errorResponse(
        409,
        CODES.recordArchived,
        "Archived invoice templates are read-only until restored"
      );
    }

    const nextStatus = parsedBody.data.status ?? template.status;
    if (parsedBody.data.isDefault === true && nextStatus === "Archived") {
      return errorResponse(
        409,
        CODES.recordArchived,
        "Archived templates cannot be set as the office default"
      );
    }
    if (parsedBody.data.isDefault === false && template.isDefault && nextStatus !== "Archived") {
      return errorResponse(
        409,
        CODES.invoiceTemplateDefaultRequired,
        "An office must retain one default active template; promote another template instead"
      );
    }

    const candidate: InvoiceTemplate = { ...template, ...parsedBody.data, id: template.id, officeId };
    const formulaErrors = validateTemplateFormulas(candidate);
    if (formulaErrors.length > 0) {
      return errorResponse(422, CODES.validationError, formulaErrors[0].message, formulaErrors);
    }

    const willArchiveDefault = nextStatus === "Archived" && template.isDefault;
    const patchPayload = { ...parsedBody.data };
    if (willArchiveDefault) {
      patchPayload.isDefault = false;
    } else if (patchPayload.isDefault === undefined) {
      delete patchPayload.isDefault;
    }
    const updated = db.updateInvoiceTemplate(template.id, patchPayload);
    const keepCurrentDefault = !willArchiveDefault && (parsedBody.data.isDefault || template.isDefault);
    ensureSingleDefaultForOffice(db, officeId, keepCurrentDefault ? updated.id : undefined);
    const refreshed = db.getInvoiceTemplateById(updated.id) ?? updated;
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceTemplateDto(refreshed));
  }),

  http.post(DUPLICATE_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveInvoiceTemplate(db, params);
    if ("response" in resolved) return resolved.response;

    const duplicated = db.duplicateInvoiceTemplate(resolved.template.id);
    ensureSingleDefaultForOffice(db, resolved.officeId);
    const refreshed = db.getInvoiceTemplateById(duplicated.id) ?? duplicated;
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceTemplateDto(refreshed), { status: 201 });
  }),

  http.post(SET_DEFAULT_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveInvoiceTemplate(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeId, template } = resolved;

    if (template.status === "Archived") {
      return errorResponse(
        409,
        CODES.recordArchived,
        "Archived templates cannot be set as the office default"
      );
    }

    ensureSingleDefaultForOffice(db, officeId, template.id);
    const refreshed = db.getInvoiceTemplateById(template.id) ?? template;
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceTemplateDto(refreshed));
  }),

  http.post(ARCHIVE_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveInvoiceTemplate(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeId, template } = resolved;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ArchiveInvoiceTemplateRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.archived) {
      db.archiveInvoiceTemplate(template.id);
      if (template.isDefault) db.updateInvoiceTemplate(template.id, { isDefault: false });
      ensureSingleDefaultForOffice(db, officeId);
    } else {
      db.unarchiveInvoiceTemplate(template.id);
      ensureSingleDefaultForOffice(db, officeId);
    }

    const refreshed = db.getInvoiceTemplateById(template.id) ?? template;
    notifyMockDbChanged();
    return HttpResponse.json(toInvoiceTemplateDto(refreshed));
  }),

  http.delete(ITEM_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveInvoiceTemplate(db, params);
    if ("response" in resolved) return resolved.response;
    const { officeId, template, state } = resolved;

    if (state.issuedInvoiceTemplateIds.has(template.id)) {
      return errorResponse(
        409,
        CODES.invoiceTemplateInUse,
        "Cannot delete an invoice template referenced by an issued invoice"
      );
    }

    db.deleteInvoiceTemplate(template.id);
    ensureSingleDefaultForOffice(db, officeId);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),
];
