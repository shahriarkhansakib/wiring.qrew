import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isApiError } from "@/api";
import type { InvoiceDto, UpdateInvoiceRequest } from "@/contracts/qrew1/invoices";
import { SEED_IDS } from "@/lib/seed-ids";
import { uuidV7 } from "@/lib/uuid-v7";
import { setMockControls } from "../inject";
import { getInvoicesState } from "../invoices-state";
import { setupMockApi } from "./helpers";
import { publishTemplate, SEED_DOC_IDS as D, SEED_TEMPLATE_IDS, serviceTemplateDocument } from "./invoice-fixtures";

/** Keys the signed-in person lacks in this test. */
const denied = vi.hoisted(() => new Set<string>());
vi.mock("@/lib/access", async (original) => {
  const actual = await original<typeof import("@/lib/access")>();
  return {
    ...actual,
    can: (...args: Parameters<typeof actual.can>) =>
      denied.has(args[1]) ? { allowed: false, reason: "no-permission" } : actual.can(...args),
  };
});

const T = SEED_IDS.tenant.sst;
const O = SEED_IDS.office.chittagong;

function body(invoice: InvoiceDto, patch: Partial<UpdateInvoiceRequest> = {}): UpdateInvoiceRequest {
  return {
    lockVersion: invoice.lockVersion,
    document: structuredClone(invoice.document),
    headerValues: invoice.headerValues,
    clientId: invoice.clientId,
    recipientName: invoice.recipientName,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    paymentTerms: invoice.paymentTerms,
    exchangeRate: invoice.exchangeRate,
    ...patch,
  };
}

async function failure(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    if (isApiError(error)) return { status: error.status, code: error.code };
    throw error;
  }
  throw new Error("Expected the request to fail");
}

const create = () =>
  api.invoices.create(T, O, { templateId: SEED_TEMPLATE_IDS.service, recipientName: "Rupsha Exports" });

describe("invoice mock contracts", () => {
  const getDb = setupMockApi();
  const state = () => getInvoicesState({ db: getDb(), tenantId: T, officeId: O });
  const publish = (templateId: string) => publishTemplate(getDb(), O, templateId);

  beforeEach(() => {
    publish(SEED_TEMPLATE_IDS.service);
    publish(SEED_TEMPLATE_IDS.service);
    publish(SEED_TEMPLATE_IDS.draftOnly);
  });

  describe("happy paths", () => {
    it("lists seeded invoices with search, status, sort and paging", async () => {
      const all = await api.invoices.list(T, O, { sort: "number", order: "asc" });
      expect(all.meta.totalItems).toBe(3);
      const issued = await api.invoices.list(T, O, { status: "issued" });
      expect(issued.items.map((i) => i.billedTo)).toEqual(["Pashur Shipping"]);
      const found = await api.invoices.list(T, O, { search: "rupsha", pageSize: 1 });
      expect(found.meta.totalItems).toBe(1);
    });

    it("invoices from a template published through the builder's API, then offers its next version", async () => {
      const made = await api.office.invoiceTemplates.create(T, O, {
        kind: "general",
        name: "Built here",
        code: "BLT",
      });
      const first = await api.office.invoiceTemplates.publish(T, O, made.id, {
        lockVersion: made.lockVersion,
      });
      const invoice = await api.invoices.create(T, O, { templateId: made.id });
      expect(invoice.draftNumber).toMatch(/^DRAFT-BLT-/);
      expect(invoice.templateVersionNo).toBe(1);

      const template = await api.office.invoiceTemplates.get(T, O, made.id);
      template.document.grandTotal.label = "Amount due";
      const saved = await api.office.invoiceTemplates.saveDraft(T, O, made.id, {
        lockVersion: template.lockVersion,
        document: template.document,
      });
      await api.office.invoiceTemplates.publish(T, O, made.id, { lockVersion: saved.lockVersion });
      expect(first.templateId).toBe(made.id);
      expect((await api.invoices.getTemplateUpgrade(T, O, invoice.id)).versionNo).toBe(2);
    });

    it("creates, fills quantities, inserts a reserved row, adds a one-off row and keeps the total", async () => {
      const created = await create();
      expect(created.templateVersionNo).toBe(2);
      expect(created.status).toBe("draft");

      const next = body(created);
      const section = next.document.sections[0]!;
      section.rows[0]!.cells[D.quantity] = "3";
      section.rows.push({ ...next.document.reservedRows[0]!, id: uuidV7() });
      section.rows.push({
        id: uuidV7(),
        origin: "template",
        locked: true,
        cells: { [D.description]: "Stationery", [D.quantity]: "2", [D.rate]: "100" },
        formula: null,
      });
      const preview = await api.invoices.preview(T, O, created.id, next);
      const saved = await api.invoices.update(T, O, created.id, next);

      // (3 x 2500 + 500 + 800 + 200) + 15% VAT = 10350.00
      expect(saved.totalMinor).toBe(1_035_000);
      expect(preview.computed?.totalMinor).toBe(1_035_000);
      expect(saved.document.sections[0]!.rows.map((r) => [r.origin, r.locked])).toEqual([
        ["template", false],
        ["template", true],
        ["reserved", false],
        ["custom", false],
      ]);
      expect(saved.lockVersion).toBe(created.lockVersion + 1);
      expect((await api.invoices.get(T, O, created.id)).totalMinor).toBe(1_035_000);
    });

    it("previews and applies a newer template version, keeping one-off rows", async () => {
      const created = await create();
      const draft = state().invoices.find((i) => i.id === created.id)!;
      Object.assign(draft, { templateVersionNo: 1, document: serviceTemplateDocument(1) });
      draft.document.sections[0]!.rows[0]!.cells[D.quantity] = "4";
      draft.document.sections[0]!.rows.push({
        id: uuidV7(),
        origin: "custom",
        locked: false,
        cells: { [D.description]: "Stationery" },
        formula: null,
      });

      const upgrade = await api.invoices.getTemplateUpgrade(T, O, draft.id);
      expect(upgrade.versionNo).toBe(2);
      const lost = upgrade.differences.find((d) => d.kind === "removed" && d.target === "row");
      expect(lost?.before).toContain("Qty: 4");

      const applied = await api.invoices.applyTemplateUpgrade(T, O, draft.id, { lockVersion: 0 });
      expect(applied.templateVersionNo).toBe(2);
      expect(applied.document.sections[0]!.rows.at(-1)?.cells[D.description]).toBe("Stationery");
    });
  });

  describe("edge cases", () => {
    it("moving a row changes no total", async () => {
      const created = await create();
      const next = body(created);
      next.document.sections[0]!.rows.reverse();
      const saved = await api.invoices.update(T, O, created.id, next);
      expect(saved.totalMinor).toBe(created.totalMinor);
    });

    it("saves a draft with a formula error and reports it", async () => {
      const created = await create();
      const next = body(created);
      next.document.grandTotal.formula = `{{$tok:${uuidV7()}}}`;
      const saved = await api.invoices.update(T, O, created.id, next);
      expect(saved.computed).toBeNull();
      expect(saved.problems.length).toBeGreaterThan(0);
    });

    it("returns an empty list when asked to", async () => {
      setMockControls({ empty: true });
      expect((await api.invoices.list(T, O)).items).toEqual([]);
    });
  });

  describe("error cases", () => {
    beforeEach(() => denied.clear());

    it("answers 403 for a missing key and saves nothing", async () => {
      const created = await create();
      const next = body(created);
      next.document.sections[0]!.title = "Other";
      denied.add("office.invoice.structure.sections");
      expect(await failure(() => api.invoices.update(T, O, created.id, next))).toEqual({
        status: 403,
        code: "FORBIDDEN",
      });
      expect((await api.invoices.get(T, O, created.id)).lockVersion).toBe(created.lockVersion);
    });

    it("rejects unpublished templates, unknown clients, both recipients and unknown invoices", async () => {
      expect(
        await failure(() => api.invoices.create(T, O, { templateId: SEED_TEMPLATE_IDS.draftOnly })),
      ).toEqual({ status: 409, code: "INVOICE_TEMPLATE_NOT_PUBLISHED" });
      expect(
        await failure(() =>
          api.invoices.create(T, O, { templateId: SEED_TEMPLATE_IDS.service, clientId: uuidV7() }),
        ),
      ).toEqual({ status: 404, code: "CUSTOMER_NOT_FOUND" });
      expect(
        await failure(() =>
          api.invoices.create(T, O, {
            templateId: SEED_TEMPLATE_IDS.service,
            clientId: uuidV7(),
            recipientName: "Both",
          }),
        ),
      ).toEqual({ status: 422, code: "VALIDATION_ERROR" });
      expect(await failure(() => api.invoices.get(T, O, uuidV7()))).toEqual({
        status: 404,
        code: "INVOICE_NOT_FOUND",
      });
    });

    it("rejects a locked row change, a stale lock version and a non-draft", async () => {
      const created = await create();
      const locked = body(created);
      locked.document.sections[0]!.rows[1]!.cells[D.rate] = "1";
      expect(await failure(() => api.invoices.update(T, O, created.id, locked))).toEqual({
        status: 422,
        code: "INVOICE_ROW_LOCKED",
      });
      expect(
        await failure(() => api.invoices.update(T, O, created.id, body(created, { lockVersion: 9 }))),
      ).toEqual({ status: 409, code: "INVOICE_VERSION_CONFLICT" });
      const issued = (await api.invoices.list(T, O, { status: "issued" })).items[0]!;
      const full = await api.invoices.get(T, O, issued.id);
      expect(await failure(() => api.invoices.update(T, O, issued.id, body(full)))).toEqual({
        status: 409,
        code: "INVOICE_NOT_DRAFT",
      });
    });

    it("has nothing to upgrade on the latest version", async () => {
      const created = await create();
      expect(await failure(() => api.invoices.getTemplateUpgrade(T, O, created.id))).toEqual({
        status: 409,
        code: "CONFLICT",
      });
      expect(
        await failure(() => api.invoices.applyTemplateUpgrade(T, O, created.id, { lockVersion: 0 })),
      ).toEqual({ status: 409, code: "CONFLICT" });
    });
  });

  describe("invoice lifecycle (issue, revise, void, history, pdf)", () => {
    beforeEach(() => denied.clear());

  describe("happy paths", () => {
    it("issues a draft, revises a quantity with a reason, reads revision 0 unchanged, downloads PDF, and voids", async () => {
      const customer = (await api.commerce.listCustomers(T, O)).items[0]!;
      const draft = await api.invoices.create(T, O, {
        templateId: SEED_TEMPLATE_IDS.service,
        clientId: customer.id,
      });

      const issued = await api.invoices.issue(T, O, draft.id, { lockVersion: draft.lockVersion });
      expect(issued.status).toBe("issued");
      expect(issued.issuedNumber).toBeTruthy();
      expect(issued.revisionNo).toBe(0);
      expect(issued.computed).not.toBeNull();

      const nextDoc = structuredClone(issued.document);
      nextDoc.sections[0]!.rows[0]!.cells[D.quantity] = "4";
      const preview = await api.invoices.previewRevision(T, O, issued.id, {
        lockVersion: issued.lockVersion,
        refreshHeader: false,
        document: nextDoc,
        headerValues: issued.headerValues,
        recipientName: null,
        dueDate: issued.dueDate,
        paymentTerms: issued.paymentTerms,
        exchangeRate: issued.exchangeRate,
      });
      expect(preview.differences.length).toBeGreaterThan(0);
      expect(preview.computed?.totalMinor).not.toBe(issued.totalMinor);

      const revised = await api.invoices.createRevision(T, O, issued.id, {
        lockVersion: issued.lockVersion,
        refreshHeader: false,
        document: nextDoc,
        headerValues: issued.headerValues,
        recipientName: null,
        dueDate: issued.dueDate,
        paymentTerms: issued.paymentTerms,
        exchangeRate: issued.exchangeRate,
        reason: "Updated quantity",
      });
      expect(revised.revisionNo).toBe(1);

      const revisions = await api.invoices.listRevisions(T, O, issued.id);
      expect(revisions.items.map((r) => r.revisionNo)).toEqual([0, 1]);
      const members = await api.office.roles.listMembers(T, O);
      const authorMembershipIds = new Set(members.map((m) => m.membershipId));
      expect(revisions.items[0]!.authorId).toBeTruthy();
      expect(authorMembershipIds.has(revisions.items[0]!.authorId!)).toBe(true);
      expect(revisions.items[1]!.authorId).toBe(revisions.items[0]!.authorId);

      const rev0 = await api.invoices.getRevision(T, O, issued.id, 0);
      expect(rev0.totalMinor).toBe(issued.totalMinor);

      const pdf = await api.invoices.exportPdf(T, O, issued.id, { revision: 0 });
      expect(pdf.contentType).toBe("application/pdf");
      expect(pdf.filename).toContain(".pdf");
      expect(pdf.blob.size).toBeGreaterThan(0);

      const voided = await api.invoices.void(T, O, issued.id, {
        lockVersion: revised.lockVersion,
        reason: "Cancelled by client",
      });
      expect(voided.status).toBe("void");
      expect(voided.voidReason).toBe("Cancelled by client");
    });
  });

  describe("edge cases", () => {
    it("keeps client snapshot frozen on rename until refreshHeader is true, and flags Bangla pdfWarnings", async () => {
      const customer = await api.commerce.createCustomer(T, O, {
        name: "Padma Trading",
        phone: null,
        email: null,
        fields: {},
      });
      const draft = await api.invoices.create(T, O, {
        templateId: SEED_TEMPLATE_IDS.service,
        clientId: customer.id,
      });
      const issued = await api.invoices.issue(T, O, draft.id, { lockVersion: draft.lockVersion });
      expect(issued.billedTo).toBe("Padma Trading");

      await api.commerce.updateCustomer(T, O, customer.id, { name: "মেঘনা ট্রেডার্স" });
      const fetched = await api.invoices.get(T, O, issued.id);
      expect(fetched.billedTo).toBe("Padma Trading");
      expect(fetched.pdfWarnings).toEqual([]);

      const refreshed = await api.invoices.createRevision(T, O, issued.id, {
        lockVersion: issued.lockVersion,
        refreshHeader: true,
        document: issued.document,
        headerValues: issued.headerValues,
        recipientName: null,
        dueDate: issued.dueDate,
        paymentTerms: issued.paymentTerms,
        exchangeRate: issued.exchangeRate,
        reason: "Refresh client name",
      });
      expect(refreshed.billedTo).toBe("মেঘনা ট্রেডার্স");
      expect(refreshed.pdfWarnings).toContain("Billed to");
    });

    it("voids a draft with formula errors and refuses PDF export with INVOICE_NOT_PRINTABLE", async () => {
      const draft = await api.invoices.create(T, O, {
        templateId: SEED_TEMPLATE_IDS.service,
        recipientName: "Broken Draft",
      });
      const broken = structuredClone(draft.document);
      broken.grandTotal.formula = "= 1 / 0";
      const updated = await api.invoices.update(T, O, draft.id, {
        lockVersion: draft.lockVersion,
        document: broken,
        headerValues: draft.headerValues,
        clientId: draft.clientId,
        recipientName: draft.recipientName,
        issueDate: draft.issueDate,
        dueDate: draft.dueDate,
        paymentTerms: draft.paymentTerms,
        exchangeRate: draft.exchangeRate,
      });
      expect(updated.computed).toBeNull();

      const voided = await api.invoices.void(T, O, draft.id, {
        lockVersion: updated.lockVersion,
        reason: "Discarded broken draft",
      });
      expect(voided.status).toBe("void");
      expect(await failure(() => api.invoices.exportPdf(T, O, draft.id))).toEqual({
        status: 409,
        code: "INVOICE_NOT_PRINTABLE",
      });
    });
  });

  describe("error cases", () => {
    it("rejects issuing with formula errors, negative total, future date, or non-draft", async () => {
      const draft = await api.invoices.create(T, O, {
        templateId: SEED_TEMPLATE_IDS.service,
        recipientName: "Error Check",
      });
      expect(
        await failure(() =>
          api.invoices.issue(T, O, draft.id, { lockVersion: draft.lockVersion, issueDate: "2099-01-01" }),
        ),
      ).toEqual({ status: 422, code: "VALIDATION_ERROR" });

      const negDoc = structuredClone(draft.document);
      negDoc.sections[0]!.rows[0]!.cells[D.quantity] = "1";
      negDoc.sections[0]!.rows[0]!.cells[D.rate] = "-50000";
      const savedNeg = await api.invoices.update(T, O, draft.id, {
        lockVersion: draft.lockVersion,
        document: negDoc,
        headerValues: draft.headerValues,
        clientId: null,
        recipientName: "Error Check",
        issueDate: null,
        dueDate: draft.dueDate,
        paymentTerms: draft.paymentTerms,
        exchangeRate: draft.exchangeRate,
      });
      expect(
        await failure(() => api.invoices.issue(T, O, draft.id, { lockVersion: savedNeg.lockVersion })),
      ).toEqual({ status: 422, code: "INVOICE_NEGATIVE_TOTAL" });

      const errDoc = structuredClone(draft.document);
      errDoc.grandTotal.formula = "= 1 / 0";
      const savedErr = await api.invoices.update(T, O, draft.id, {
        lockVersion: savedNeg.lockVersion,
        document: errDoc,
        headerValues: draft.headerValues,
        clientId: null,
        recipientName: "Error Check",
        issueDate: null,
        dueDate: draft.dueDate,
        paymentTerms: draft.paymentTerms,
        exchangeRate: draft.exchangeRate,
      });
      expect(
        await failure(() => api.invoices.issue(T, O, draft.id, { lockVersion: savedErr.lockVersion })),
      ).toEqual({ status: 422, code: "INVOICE_FORMULA_ERROR" });

      const issued = (await api.invoices.list(T, O, { status: "issued" })).items[0]!;
      const fullIssued = await api.invoices.get(T, O, issued.id);
      expect(
        await failure(() => api.invoices.issue(T, O, issued.id, { lockVersion: fullIssued.lockVersion })),
      ).toEqual({ status: 409, code: "INVOICE_NOT_DRAFT" });
    });

    it("rejects no-op revisions, values-only structural edits, locked rows, and double void", async () => {
      const draft = await create();
      const full = await api.invoices.issue(T, O, draft.id, { lockVersion: draft.lockVersion });

      expect(
        await failure(() =>
          api.invoices.createRevision(T, O, full.id, {
            lockVersion: full.lockVersion,
            refreshHeader: false,
            document: full.document,
            headerValues: full.headerValues,
            recipientName: full.recipientName,
            dueDate: full.dueDate,
            paymentTerms: full.paymentTerms,
            exchangeRate: full.exchangeRate,
            reason: "No changes",
          }),
        ),
      ).toEqual({ status: 409, code: "INVOICE_REVISION_NO_CHANGES" });

      denied.add("office.invoice.general.revise.structure");
      const structDoc = structuredClone(full.document);
      structDoc.sections[0]!.title = "Renamed";
      expect(
        await failure(() =>
          api.invoices.previewRevision(T, O, full.id, {
            lockVersion: full.lockVersion,
            refreshHeader: false,
            document: structDoc,
            headerValues: full.headerValues,
            recipientName: full.recipientName,
            dueDate: full.dueDate,
            paymentTerms: full.paymentTerms,
            exchangeRate: full.exchangeRate,
          }),
        ),
      ).toEqual({ status: 403, code: "FORBIDDEN" });
      denied.clear();

      const lockedDoc = structuredClone(full.document);
      lockedDoc.sections[0]!.rows[1]!.cells[D.rate] = "999";
      expect(
        await failure(() =>
          api.invoices.previewRevision(T, O, full.id, {
            lockVersion: full.lockVersion,
            refreshHeader: false,
            document: lockedDoc,
            headerValues: full.headerValues,
            recipientName: full.recipientName,
            dueDate: full.dueDate,
            paymentTerms: full.paymentTerms,
            exchangeRate: full.exchangeRate,
          }),
        ),
      ).toEqual({ status: 422, code: "INVOICE_ROW_LOCKED" });

      const voided = await api.invoices.void(T, O, full.id, {
        lockVersion: full.lockVersion,
        reason: "Void once",
      });
      expect(
        await failure(() =>
          api.invoices.void(T, O, full.id, { lockVersion: voided.lockVersion, reason: "Void twice" }),
        ),
      ).toEqual({ status: 409, code: "INVOICE_ALREADY_VOID" });
    });
  });
  });
});
