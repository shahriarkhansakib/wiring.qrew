import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isApiError } from "@/api";
import type { InvoiceDocument, InvoiceDto, UpdateInvoiceRequest } from "@/contracts/qrew1/invoices";
import { SEED_IDS } from "@/lib/seed-ids";
import { getOpsFilesOfficeState } from "../ops-files-state";
import { setupMockApi } from "./helpers";
import { id, publishTemplate, SEED_TEMPLATE_IDS, serviceTemplateDocument } from "./invoice-fixtures";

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
const TITLE_CELL = id(201);
const WEIGHT_CELL = id(202);
const EXPENSE_CHARGE = id(203);

async function failure(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    if (isApiError(error)) return { status: error.status, code: error.code };
    throw error;
  }
  throw new Error("Expected the request to fail");
}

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

/** The service template, reading the file's title, its weight and one expense category. */
function fileDocument(token: string): InvoiceDocument {
  const document = serviceTemplateDocument(1);
  const cell = { rowspan: 1, colspan: 1, row: 1 };
  document.header.rows = 2;
  document.header.cells.push(
    { ...cell, id: TITLE_CELL, col: 0, label: "File", source: { kind: "file", field: "title" } },
    { ...cell, id: WEIGHT_CELL, col: 1, label: "Weight", source: { kind: "file", field: "weight" } },
  );
  document.sections[0]!.charges.push({
    id: EXPENSE_CHARGE,
    label: "Expenses",
    formula: `{{$tok:EXP_${token}}}`,
  });
  return document;
}

describe("file invoice mock contracts", () => {
  const getDb = setupMockApi();
  let fileId = "";
  let token = "";
  let categoryId = "";
  let templateId = "";

  const file = () =>
    getOpsFilesOfficeState(getDb(), T, O).files.find((f) => f.id === fileId)!;
  const spend = (amountMinor: number) =>
    api.office.expenses.create(T, O, { categoryId, amountMinor, description: "Port dues", fileId });
  const makeTemplate = async (document: InvoiceDocument) => {
    const made = await api.office.invoiceTemplates.create(T, O, {
      kind: "file",
      name: "File bill",
      code: "FIL",
    });
    const saved = await api.office.invoiceTemplates.saveDraft(T, O, made.id, {
      lockVersion: made.lockVersion,
      document,
    });
    await api.office.invoiceTemplates.publish(T, O, made.id, { lockVersion: saved.lockVersion });
    return made.id;
  };
  const create = () => api.invoices.create(T, O, { templateId, fileId });

  beforeEach(async () => {
    denied.clear();
    const target = getOpsFilesOfficeState(getDb(), T, O).files.find((f) => f.clientId)!;
    fileId = target.id;
    target.lifecycle = "open";
    target.fields = { ...target.fields, weight: 12 };
    const category = (await api.office.expenseCategories.list(T, O)).items[0]!;
    token = category.token;
    categoryId = category.id;
    templateId = await makeTemplate(fileDocument(token));
  });

  describe("happy paths", () => {
    it("bills the file's client, reads its values live and freezes them on issue", async () => {
      const made = await create();
      expect(made).toMatchObject({ kind: "file", fileId, clientId: file().clientId });
      expect(made.fileNumber).toBe(file().displayNumber);
      const before = made.computed!;
      const spent = Number(before.expenseValues![`EXP_${token}`]);

      await spend(250_00);
      file().title = "Renamed shipment";
      const reloaded = await api.invoices.get(T, O, made.id);
      expect(Number(reloaded.computed!.expenseValues![`EXP_${token}`])).toBe(spent + 250);
      expect(reloaded.computed!.totalMinor).toBe(before.totalMinor + 250_00);
      expect(reloaded.computed!.header.cells.find((c) => c.id === TITLE_CELL)?.value).toBe(
        "Renamed shipment",
      );

      const issued = await api.invoices.issue(T, O, made.id, { lockVersion: reloaded.lockVersion });
      await spend(100_00);
      file().title = "Changed after issue";
      const frozen = await api.invoices.get(T, O, made.id);
      expect(frozen.computed!.totalMinor).toBe(issued.computed!.totalMinor);
      expect(frozen.computed!.header.cells.find((c) => c.id === TITLE_CELL)?.value).toBe(
        "Renamed shipment",
      );

      const { lockVersion, document, headerValues, recipientName, dueDate, paymentTerms, exchangeRate } =
        body(issued);
      const revision = { lockVersion, document, headerValues, recipientName, dueDate, paymentTerms, exchangeRate };
      const preview = (refreshHeader: boolean) =>
        api.invoices.previewRevision(T, O, made.id, { ...revision, refreshHeader });
      expect((await preview(false)).differences).toEqual([]);
      const refreshed = await preview(true);
      expect(refreshed.differences.map((d) => d.label)).toEqual(
        expect.arrayContaining(["File", `EXP_${token}`]),
      );
    });

    it("lists one file's invoices", async () => {
      const made = await create();
      const list = await api.invoices.list(T, O, { fileId });
      expect(list.items.map((i) => i.id)).toEqual([made.id]);
      expect(list.items[0]).toMatchObject({
        kind: "file",
        fileNumber: file().displayNumber,
        totalMinor: made.computed!.totalMinor,
      });
    });
  });

  describe("edge cases", () => {
    it("reports a missing file value on its cell, and computes nothing once a formula reads it", async () => {
      delete file().fields.weight;
      const made = await create();
      const onCell = expect.objectContaining({
        code: "FILE_VALUE_MISSING",
        location: { kind: "header", cellId: WEIGHT_CELL },
      });
      expect(made.problems).toContainEqual(onCell);
      expect(made.computed).not.toBeNull();

      const document = structuredClone(made.document);
      document.sections[0]!.charges.push({
        id: id(204),
        label: "Handling",
        formula: `{{$tok:${WEIGHT_CELL}}}`,
      });
      const saved = await api.invoices.update(T, O, made.id, body(made, { document }));
      expect(saved.computed).toBeNull();
      expect(saved.problems).toContainEqual(onCell);
      const [listed] = (await api.invoices.list(T, O, { fileId })).items;
      expect(listed!.totalMinor).toBe(0);
    });

    it("issues with a missing value no formula reads", async () => {
      delete file().fields.weight;
      const made = await create();
      const issued = await api.invoices.issue(T, O, made.id, { lockVersion: made.lockVersion });
      expect(issued.status).toBe("issued");
    });

    it("still bills a completed file", async () => {
      file().lifecycle = "completed";
      expect((await create()).status).toBe("draft");
    });
  });

  describe("error cases", () => {
    it("refuses a file template without a file, and a file it cannot bill", async () => {
      expect(await failure(() => api.invoices.create(T, O, { templateId }))).toEqual({
        status: 422,
        code: "VALIDATION_ERROR",
      });
      file().lifecycle = "cancelled";
      expect(await failure(create)).toEqual({ status: 409, code: "FILE_CANCELLED" });
    });

    it("keeps the invoice billed to the file's client", async () => {
      expect(
        await failure(() =>
          api.invoices.create(T, O, { templateId, fileId, recipientName: "Someone else" }),
        ),
      ).toEqual({ status: 422, code: "FILE_CLIENT_MISMATCH" });
      const made = await create();
      expect(
        await failure(() =>
          api.invoices.update(T, O, made.id, body(made, { clientId: null })),
        ),
      ).toEqual({ status: 422, code: "FILE_CLIENT_MISMATCH" });
    });

    it("refuses file values added by a general invoice's revision", async () => {
      publishTemplate(getDb(), O, SEED_TEMPLATE_IDS.service);
      const general = await api.invoices.create(T, O, {
        templateId: SEED_TEMPLATE_IDS.service,
        recipientName: "Rupsha Exports",
      });
      const issued = await api.invoices.issue(T, O, general.id, { lockVersion: general.lockVersion });
      expect(
        await failure(() =>
          api.invoices.previewRevision(T, O, general.id, {
            lockVersion: issued.lockVersion,
            refreshHeader: false,
            document: fileDocument(token),
            headerValues: issued.headerValues,
            recipientName: issued.recipientName,
            dueDate: issued.dueDate,
            paymentTerms: issued.paymentTerms,
            exchangeRate: issued.exchangeRate,
          }),
        ),
      ).toEqual({ status: 422, code: "VALIDATION_ERROR" });
    });

    it("will not issue once the file has another client", async () => {
      const made = await create();
      file().clientId = id(999);
      expect(
        await failure(() => api.invoices.issue(T, O, made.id, { lockVersion: made.lockVersion })),
      ).toEqual({ status: 422, code: "FILE_CLIENT_MISMATCH" });
    });

    it("takes the file keys, not the general ones", async () => {
      denied.add("office.invoice.file.create");
      expect(await failure(create)).toEqual({ status: 403, code: "FORBIDDEN" });
      denied.clear();
      denied.add("office.invoice.general.create").add("office.invoice.general.issue");
      const made = await create();
      denied.add("office.invoice.file.issue");
      expect(
        await failure(() => api.invoices.issue(T, O, made.id, { lockVersion: made.lockVersion })),
      ).toEqual({ status: 403, code: "FORBIDDEN" });
    });

    it("keeps file cells and EXP_ tokens out of general templates and invoices", async () => {
      expect(
        await failure(() =>
          api.office.invoiceTemplates.create(T, O, {
            kind: "general",
            name: "Copy",
            code: "CPY",
            sourceTemplateId: templateId,
          }),
        ),
      ).toEqual({ status: 422, code: "VALIDATION_ERROR" });
      publishTemplate(getDb(), O, SEED_TEMPLATE_IDS.service);
      const general = await api.invoices.create(T, O, { templateId: SEED_TEMPLATE_IDS.service });
      expect(
        await failure(() =>
          api.invoices.update(T, O, general.id, body(general, { document: fileDocument(token) })),
        ),
      ).toEqual({ status: 422, code: "VALIDATION_ERROR" });
    });
  });
});
