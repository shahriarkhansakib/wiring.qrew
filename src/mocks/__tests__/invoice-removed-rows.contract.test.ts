import { beforeEach, describe, expect, it } from "vitest";
import { api } from "@/api";
import type { InvoiceDto, UpdateInvoiceRequest } from "@/contracts/qrew1/invoices";
import { SEED_IDS } from "@/lib/seed-ids";
import { getInvoiceTemplateState } from "../invoice-template-state";
import { setupMockApi } from "./helpers";
import { publishTemplate, SEED_DOC_IDS as D, SEED_TEMPLATE_IDS } from "./invoice-fixtures";

const T = SEED_IDS.tenant.sst;
const O = SEED_IDS.office.chittagong;
const ref = (id: string) => `{{$tok:${id}}}`;

const LINE = "Service fee";
const WARNING = {
  code: "ROW_NOT_ON_INVOICE",
  message: `'${LINE}' is not on this invoice, so it counts as 0`,
  location: { kind: "charge", sectionId: D.section, chargeId: D.vatCharge },
};

function body(invoice: InvoiceDto): UpdateInvoiceRequest {
  const { lockVersion, headerValues, clientId, recipientName } = invoice;
  const { issueDate, dueDate, paymentTerms, exchangeRate } = invoice;
  const document = structuredClone(invoice.document);
  return { lockVersion, document, headerValues, clientId, recipientName, issueDate, dueDate, paymentTerms, exchangeRate };
}

function withoutLine(request: UpdateInvoiceRequest): UpdateInvoiceRequest {
  const section = request.document.sections[0]!;
  section.rows = section.rows.filter((row) => row.id !== D.serviceFee);
  return request;
}

describe("a formula that names a removed template line", () => {
  const getDb = setupMockApi();

  /** VAT is a tenth of both lines: Design 1500 (quantity typed below) and Service fee 500. */
  beforeEach(() => {
    publishTemplate(getDb(), O, SEED_TEMPLATE_IDS.service);
    const version = getInvoiceTemplateState(getDb(), O).versions.find(
      (v) => v.templateId === SEED_TEMPLATE_IDS.service,
    )!;
    version.document.sections[0]!.charges[0]!.formula = `(${ref(D.design)} + ${ref(D.serviceFee)}) * 0.1`;
    // A locked line cannot be removed.
    version.document.sections[0]!.rows[1]!.locked = false;
  });

  const draft = async () => {
    const created = await api.invoices.create(T, O, {
      templateId: SEED_TEMPLATE_IDS.service,
      recipientName: "Rupsha Exports",
    });
    const request = body(created);
    request.document.sections[0]!.rows[0]!.cells[D.quantity] = "1";
    return api.invoices.update(T, O, created.id, request);
  };

  describe("happy paths", () => {
    it("counts it as 0 and names it on the draft, the preview and the issue", async () => {
      const full = await draft();
      expect(full).toMatchObject({ totalMinor: 220_000, formulaWarnings: [] });

      const request = withoutLine(body(full));
      const preview = await api.invoices.preview(T, O, full.id, request);
      expect(preview).toMatchObject({ problems: [], formulaWarnings: [WARNING] });

      const saved = await api.invoices.update(T, O, full.id, request);
      expect(saved).toMatchObject({ totalMinor: 165_000, formulaWarnings: [WARNING] });

      const issued = await api.invoices.issue(T, O, full.id, { lockVersion: saved.lockVersion });
      expect(issued).toMatchObject({ totalMinor: 165_000, formulaWarnings: [WARNING] });
      expect((await api.invoices.get(T, O, full.id)).formulaWarnings).toEqual([]);
    });
  });

  describe("edge cases", () => {
    it("does the same in a revision", async () => {
      const full = await draft();
      const issued = await api.invoices.issue(T, O, full.id, { lockVersion: full.lockVersion });
      const { document, lockVersion, headerValues, recipientName, dueDate, paymentTerms, exchangeRate } =
        withoutLine(body(issued));
      const request = { document, lockVersion, headerValues, recipientName, dueDate, paymentTerms, exchangeRate };
      const preview = await api.invoices.previewRevision(T, O, full.id, { ...request, refreshHeader: false });
      expect(preview.formulaWarnings).toEqual([WARNING]);
      const revised = await api.invoices.createRevision(T, O, full.id, {
        ...request,
        refreshHeader: false,
        reason: "Not needed",
      });
      expect(revised).toMatchObject({ totalMinor: 165_000, formulaWarnings: [WARNING] });
    });
  });

  describe("error cases", () => {
    it("still reports an id the template never had", async () => {
      const full = await draft();
      const request = body(full);
      request.document.sections[0]!.charges[0]!.formula = ref("0195b000-0000-7000-8000-000000009999");
      const saved = await api.invoices.update(T, O, full.id, request);
      expect(saved).toMatchObject({ computed: null, formulaWarnings: [] });
      expect(saved.problems.map((p) => p.code)).toEqual(["UNKNOWN_TOKEN"]);
    });
  });
});
