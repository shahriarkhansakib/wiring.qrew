import { describe, expect, it } from "vitest";
import { addCharge, addColumn } from "@/components/invoice-document";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  InvoiceNumberPreviewDtoSchema,
  InvoiceTemplateDtoSchema,
  InvoiceTemplateListDtoSchema,
  InvoiceTemplateVersionDtoSchema,
  InvoiceTemplateVersionListDtoSchema,
  type InvoiceDocument,
  type InvoiceTemplateDto,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

setupMockApi();

const tenantId = SEED_IDS.tenant.sst;
const officeId = SEED_IDS.office.chittagong;
const templates = api.office.invoiceTemplates;
const UNKNOWN = "01960000-0000-7000-8000-000000000000";

const create = (code: string, sourceTemplateId?: string) =>
  templates.create(tenantId, officeId, {
    kind: "general",
    name: `Template ${code}`,
    code,
    sourceTemplateId,
  });

const saveDraft = (template: InvoiceTemplateDto, document: InvoiceDocument) =>
  templates.saveDraft(tenantId, officeId, template.id, {
    lockVersion: template.lockVersion,
    document,
  });

const publish = (template: InvoiceTemplateDto) =>
  templates.publish(tenantId, officeId, template.id, { lockVersion: template.lockVersion });

async function failure(request: Promise<unknown>): Promise<ApiError> {
  const error = await request.then(
    () => null,
    (cause: unknown) => cause,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

/** A VAT column and a VAT charge on the first section. */
function withVat(document: InvoiceDocument): InvoiceDocument {
  const section = document.sections[0]!;
  const column = addColumn(document, { label: "Note", type: "text" }).document as InvoiceDocument;
  return addCharge(column, section.id, "VAT", `{{$tok:${section.baseId}}} * 0.15`)
    .document as InvoiceDocument;
}

describe("Office invoice templates MSW contract", () => {
  describe("happy paths", () => {
    it("creates, edits, publishes v1 and v2, and reads v1 back unchanged", async () => {
      const created = InvoiceTemplateDtoSchema.parse(await create("NEW"));
      expect(created).toMatchObject({ latestVersionNo: 0, isDefault: false, problems: [] });
      expect(created.document.columns.map((c) => c.label)).toEqual([
        "SL",
        "Description",
        "Quantity",
        "Rate",
        "Amount",
      ]);

      const saved = await saveDraft(created, withVat(created.document));
      expect(saved.lockVersion).toBe(1);
      const v1 = InvoiceTemplateVersionDtoSchema.parse(await publish(saved));

      const changed = structuredClone(saved.document);
      changed.grandTotal.label = "Balance due";
      await publish(await saveDraft(saved, changed));

      const versions = InvoiceTemplateVersionListDtoSchema.parse(
        await templates.versions(tenantId, officeId, created.id),
      );
      expect(versions.items.map((v) => v.versionNo)).toEqual([2, 1]);
      const again = await templates.version(tenantId, officeId, created.id, 1);
      expect(again.document).toEqual(v1.document);
      expect(again.document.grandTotal.label).toBe("Total");
    });

    it("renames, sets the default, archives and restores", async () => {
      const list = InvoiceTemplateListDtoSchema.parse(await templates.list(tenantId, officeId));
      const other = list.items.find((t) => !t.isDefault)!;

      const renamed = await templates.update(tenantId, officeId, other.id, {
        name: "Renamed",
        isDefault: true,
      });
      expect(renamed).toMatchObject({ name: "Renamed", isDefault: true });
      const after = await templates.list(tenantId, officeId);
      expect(after.items.filter((t) => t.isDefault).map((t) => t.id)).toEqual([other.id]);

      const archived = await templates.archive(tenantId, officeId, other.id);
      expect(archived).toMatchObject({ status: "archived", isDefault: false });
      const restored = await templates.restore(tenantId, officeId, other.id);
      expect(restored).toMatchObject({ status: "active", isDefault: false });
    });

    it("saves numbering and previews the next numbers without taking them", async () => {
      const created = await create("NUM");
      const saved = InvoiceTemplateDtoSchema.parse(
        await templates.saveNumbering(tenantId, officeId, created.id, {
          draft: { format: "D-{PREFIX}-{SEQ:3}", resetPeriod: "never" },
          issued: { format: "{PREFIX}/{SEQ:3}", resetPeriod: "never" },
        }),
      );
      expect(saved.numbering.issued.format).toBe("{PREFIX}/{SEQ:3}");
      for (let i = 0; i < 2; i += 1) {
        const next = InvoiceNumberPreviewDtoSchema.parse(
          await templates.previewNumbers(tenantId, officeId, created.id),
        );
        expect(next).toEqual({ draft: "D-NUM-001", issued: "NUM/001" });
      }
    });
  });

  describe("edge cases", () => {
    it("saves a draft with a broken formula but does not publish it, listing every error", async () => {
      const created = await create("BROKEN");
      const document = structuredClone(created.document);
      document.grandTotal.formula = "{{$tok:nothing}}";
      document.sections[0]!.subtotal.formula = "{{$tok:gone}}";

      const saved = await saveDraft(created, document);
      expect(saved.problems).toHaveLength(2);
      const error = await failure(publish(saved));
      expect(error.status).toBe(422);
      expect(error.details).toHaveLength(2);
    });

    it("duplicates under new ids with its own numbering", async () => {
      const list = await templates.list(tenantId, officeId);
      const source = await templates.get(tenantId, officeId, list.items[0]!.id);
      const copy = await create("COPY", source.id);

      expect(copy.problems).toEqual([]);
      expect(copy.document.sections[0]!.id).not.toBe(source.document.sections[0]!.id);
      expect(copy.document.sections[0]!.charges[0]!.formula).toContain(
        copy.document.sections[0]!.baseId,
      );
      expect(copy.numbering.issued.format).toBe("{PREFIX}-{YYYY}-{SEQ:4}");
    });

    it("has no templates in an office that was not seeded", async () => {
      const list = await templates.list(tenantId, SEED_IDS.office.mongla);
      expect(list.items).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("rejects a stale lockVersion without changing the draft", async () => {
      const created = await create("STALE");
      const first = await saveDraft(created, withVat(created.document));
      const error = await failure(saveDraft(created, created.document));

      expect(error).toMatchObject({ status: 409, code: "STALE_LOCK_VERSION" });
      const current = await templates.get(tenantId, officeId, created.id);
      expect(current.document).toEqual(first.document);
      await expect(publish(created)).rejects.toMatchObject({ code: "STALE_LOCK_VERSION" });
    });

    it("rejects a taken code and colliding number formats", async () => {
      const created = await create("TAKEN");
      expect(await failure(create("taken"))).toMatchObject({ code: "TEMPLATE_CODE_TAKEN" });

      const clash = await failure(
        templates.saveNumbering(tenantId, officeId, created.id, {
          draft: { format: "DRAFT-PDA-{SEQ:4}", resetPeriod: "never" },
          issued: { format: "{PREFIX}-{SEQ}", resetPeriod: "never" },
        }),
      );
      expect(clash).toMatchObject({ status: 409, code: "INVOICE_NUMBER_FORMAT_CONFLICT" });
    });

    it("rejects {FILE_NO}, an unpublished default, an unchanged publish and archived edits", async () => {
      const created = await create("RULES");
      const fileNo = await failure(
        templates.saveNumbering(tenantId, officeId, created.id, {
          draft: { format: "{FILE_NO}-{SEQ}", resetPeriod: "never" },
          issued: { format: "{PREFIX}-{SEQ}", resetPeriod: "never" },
        }),
      );
      expect(fileNo.details?.[0]?.field).toBe("draft.format");

      await expect(
        templates.update(tenantId, officeId, created.id, { isDefault: true }),
      ).rejects.toMatchObject({ code: "TEMPLATE_NOT_PUBLISHED" });

      await publish(created);
      await expect(publish(created)).rejects.toMatchObject({ code: "NOTHING_TO_PUBLISH" });

      await templates.archive(tenantId, officeId, created.id);
      await expect(saveDraft(created, withVat(created.document))).rejects.toMatchObject({
        code: "RECORD_ARCHIVED",
      });
    });

    it("answers 404, 422 and 400 with the error envelope", async () => {
      await expect(templates.get(tenantId, officeId, UNKNOWN)).rejects.toMatchObject({
        status: 404,
        code: "INVOICE_TEMPLATE_NOT_FOUND",
      });
      await expect(create("COPY2", UNKNOWN)).rejects.toMatchObject({ status: 404 });
      const list = await templates.list(tenantId, officeId);
      await expect(
        templates.version(tenantId, officeId, list.items[0]!.id, 99),
      ).rejects.toMatchObject({ code: "INVOICE_TEMPLATE_VERSION_NOT_FOUND" });

      const base = `/tenants/${tenantId}/offices/${officeId}/invoice-templates`;
      const invalid = await rawRequest(base, {
        method: "POST",
        body: { name: "", code: "no spaces" },
      });
      expect(invalid.status).toBe(422);
      ApiErrorSchema.parse(invalid.body);
      const notJson = await rawRequest(base, { method: "POST", rawBody: "{" });
      expect(notJson.status).toBe(400);
    });
  });
});
