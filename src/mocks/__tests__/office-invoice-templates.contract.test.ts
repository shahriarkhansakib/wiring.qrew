import { describe, expect, it } from "vitest";
import { z } from "zod";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  InvoiceTemplateDtoSchema,
  InvoiceTemplateResourcesDtoSchema,
  OFFICE_ERROR_CODES,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { markInvoiceTemplateInUse } from "../office-state";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Invoice Templates MSW contract", () => {
  describe("happy paths", () => {
    it("lists office invoice templates and studio resources", async () => {
      const templates = z
        .array(InvoiceTemplateDtoSchema)
        .parse(await api.office.invoiceTemplates.list(SEED_IDS.office.chittagong));
      expect(templates.length).toBeGreaterThanOrEqual(4);
      expect(templates.filter((t) => t.isDefault)).toHaveLength(1);

      const resources = InvoiceTemplateResourcesDtoSchema.parse(
        await api.office.invoiceTemplates.resources(SEED_IDS.office.chittagong)
      );
      expect(resources.catalog.length).toBeGreaterThan(0);
      expect(resources.operationalFiles.length).toBeGreaterThan(0);
    });

    it("creates, updates, duplicates, sets default, archives, restores, and deletes a template", async () => {
      const officeId = SEED_IDS.office.chittagong;

      const created = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.create(officeId, {
          name: "Customs Clearance Pro",
          code: "CUST-PRO-01",
          globalConstants: { BASE_VAT: 0.15 },
          localConstants: { AGENCY_FEE: 300 },
          sections: [
            {
              id: "sec_1",
              title: "Customs",
              rows: [
                {
                  id: "r_1",
                  token: "BASE_LINE",
                  name: "Base Filing",
                  equation: "= AGENCY_FEE * (1 + BASE_VAT)",
                },
              ],
              charges: [],
              subtotal: {
                token: "SEC1_TOTAL",
                label: "Section Total",
                equation: "= BASE_LINE",
              },
            },
          ],
          grandTotal: {
            token: "TOTAL",
            label: "TOTAL",
            equation: "= SEC1_TOTAL",
          },
        })
      );
      expect(created.name).toBe("Customs Clearance Pro");
      expect(created.status).toBe("Active");
      expect(created.currency).toBe("USD");
      expect(created.currencySymbol).toBe("$");

      const updated = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.update(officeId, created.id, {
          name: "Customs Clearance Enterprise",
          description: "Updated tariff rules",
        })
      );
      expect(updated.name).toBe("Customs Clearance Enterprise");

      const duplicated = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.duplicate(officeId, updated.id)
      );
      expect(duplicated.name).toContain("(Copy)");
      expect(duplicated.isDefault).toBe(false);

      const setDefaultRes = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.setDefault(officeId, duplicated.id)
      );
      expect(setDefaultRes.isDefault).toBe(true);

      const allAfterDefault = await api.office.invoiceTemplates.list(officeId);
      expect(allAfterDefault.filter((t) => t.isDefault).map((t) => t.id)).toEqual([
        duplicated.id,
      ]);

      const patchedDefault = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.update(officeId, duplicated.id, {
          name: "Customs Clearance Copy Edited",
        })
      );
      expect(patchedDefault.isDefault).toBe(true);

      const archived = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.archive(officeId, updated.id, { archived: true })
      );
      expect(archived.status).toBe("Archived");

      const restored = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.archive(officeId, updated.id, { archived: false })
      );
      expect(restored.status).toBe("Active");

      await expect(
        api.office.invoiceTemplates.delete(officeId, updated.id)
      ).resolves.toBeUndefined();
    });
  });

  describe("edge cases", () => {
    it("handles an office with zero templates, ?mock_empty=1, and first-template auto-default", async () => {
      const emptyOfficeId = SEED_IDS.office.mongla;
      const initial = z
        .array(InvoiceTemplateDtoSchema)
        .parse(await api.office.invoiceTemplates.list(emptyOfficeId));
      expect(initial).toEqual([]);

      const first = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.create(emptyOfficeId, {
          name: "A".repeat(120),
          isDefault: false,
        })
      );
      expect(first.isDefault).toBe(true);
      expect(first.name).toHaveLength(120);

      setMockControls({ empty: true });
      const forcedEmpty = z
        .array(InvoiceTemplateDtoSchema)
        .parse(await api.office.invoiceTemplates.list(SEED_IDS.office.chittagong));
      expect(forcedEmpty).toEqual([]);

      const emptyResources = InvoiceTemplateResourcesDtoSchema.parse(
        await api.office.invoiceTemplates.resources(SEED_IDS.office.chittagong)
      );
      expect(emptyResources).toEqual({ catalog: [], operationalFiles: [] });
    });

    it("promotes the next active template when the current default template is archived", async () => {
      const officeId = SEED_IDS.office.chittagong;
      const list = await api.office.invoiceTemplates.list(officeId);
      const currentDefault = list.find((t) => t.isDefault)!;

      const archived = InvoiceTemplateDtoSchema.parse(
        await api.office.invoiceTemplates.archive(officeId, currentDefault.id, {
          archived: true,
        })
      );
      expect(archived.isDefault).toBe(false);

      const nextList = await api.office.invoiceTemplates.list(officeId);
      const activeDefaults = nextList.filter((t) => t.status === "Active" && t.isDefault);
      expect(activeDefaults).toHaveLength(1);
      expect(activeDefaults[0].id).not.toBe(currentDefault.id);
    });
  });

  describe("error cases", () => {
    it("returns 400 for malformed JSON body", async () => {
      const { status, body } = await rawRequest(
        `/offices/${SEED_IDS.office.chittagong}/invoice-templates`,
        { method: "POST", rawBody: "{not-json" }
      );
      expect(status).toBe(400);
      ApiErrorSchema.parse(body);
    });

    it("returns 404 for unknown office or template id", async () => {
      try {
        await api.office.invoiceTemplates.list(UNKNOWN_UUID_V7);
        throw new Error("Expected 404");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) {
          expect(err.status).toBe(404);
          expect(err.code).toBe(OFFICE_ERROR_CODES.officeNotFound);
        }
      }

      const { status, body } = await rawRequest(
        `/offices/${SEED_IDS.office.chittagong}/invoice-templates/${UNKNOWN_UUID_V7}`,
        { method: "DELETE" }
      );
      expect(status).toBe(404);
      const parsed = ApiErrorSchema.parse(body);
      expect(parsed.error.code).toBe(OFFICE_ERROR_CODES.invoiceTemplateNotFound);
    });

    it("returns 422 VALIDATION_ERROR for unknown token-pool keys, circular formulas, bad UUID, or strict extra fields", async () => {
      const officeId = SEED_IDS.office.chittagong;

      const badToken = await rawRequest(`/offices/${officeId}/invoice-templates`, {
        method: "POST",
        body: {
          name: "Invalid Token Template",
          sections: [
            {
              id: "sec_1",
              title: "S1",
              rows: [{ id: "r1", token: "LINE_1", name: "Line", equation: "= UNKNOWN_TOKEN * 2" }],
              subtotal: { token: "SUB_1", label: "Sub", equation: "= LINE_1" },
            },
          ],
          grandTotal: { token: "TOTAL", label: "Total", equation: "= SUB_1" },
        },
      });
      expect(badToken.status).toBe(422);
      const badTokenErr = ApiErrorSchema.parse(badToken.body);
      expect(badTokenErr.error.code).toBe(OFFICE_ERROR_CODES.validationError);
      expect(badTokenErr.error.details?.some((d) => d.message.includes("UNKNOWN_TOKEN"))).toBe(true);

      const cycle = await rawRequest(`/offices/${officeId}/invoice-templates`, {
        method: "POST",
        body: {
          name: "Cycle Template",
          sections: [
            {
              id: "sec_1",
              title: "S1",
              rows: [
                { id: "r1", token: "A_TOKEN", name: "A", equation: "= B_TOKEN" },
                { id: "r2", token: "B_TOKEN", name: "B", equation: "= A_TOKEN" },
              ],
              subtotal: { token: "SUB_1", label: "Sub", equation: "= A_TOKEN" },
            },
          ],
          grandTotal: { token: "TOTAL", label: "Total", equation: "= SUB_1" },
        },
      });
      expect(cycle.status).toBe(422);
      const cycleErr = ApiErrorSchema.parse(cycle.body);
      expect(cycleErr.error.code).toBe(OFFICE_ERROR_CODES.validationError);

      const badUuid = await rawRequest(`/offices/not-a-uuid/invoice-templates`);
      expect(badUuid.status).toBe(422);
      ApiErrorSchema.parse(badUuid.body);

      const unknownField = await rawRequest(`/offices/${officeId}/invoice-templates`, {
        method: "POST",
        body: { name: "Extra", unexpectedField: 123 },
      });
      expect(unknownField.status).toBe(422);
      ApiErrorSchema.parse(unknownField.body);

      const clientCurrencyPost = await rawRequest(`/offices/${officeId}/invoice-templates`, {
        method: "POST",
        body: { name: "Client Currency", currency: "EUR", currencySymbol: "€" },
      });
      expect(clientCurrencyPost.status).toBe(422);
      const clientCurrencyPostErr = ApiErrorSchema.parse(clientCurrencyPost.body);
      expect(clientCurrencyPostErr.error.code).toBe(OFFICE_ERROR_CODES.validationError);

      const list = await api.office.invoiceTemplates.list(officeId);
      const clientCurrencyPatch = await rawRequest(
        `/offices/${officeId}/invoice-templates/${list[0].id}`,
        { method: "PATCH", body: { currency: "BDT" } }
      );
      expect(clientCurrencyPatch.status).toBe(422);
      const clientCurrencyPatchErr = ApiErrorSchema.parse(clientCurrencyPatch.body);
      expect(clientCurrencyPatchErr.error.code).toBe(OFFICE_ERROR_CODES.validationError);
    });

    it("returns 409 when deleting a template referenced by an issued invoice, unsetting sole default, or setting archived template as default", async () => {
      const officeId = SEED_IDS.office.chittagong;
      const list = await api.office.invoiceTemplates.list(officeId);
      const target = list.find((t) => !t.isDefault)!;
      const currentDefault = list.find((t) => t.isDefault)!;

      markInvoiceTemplateInUse(getStore(), officeId, target.id);

      const delInUse = await rawRequest(`/offices/${officeId}/invoice-templates/${target.id}`, {
        method: "DELETE",
      });
      expect(delInUse.status).toBe(409);
      const delErr = ApiErrorSchema.parse(delInUse.body);
      expect(delErr.error.code).toBe(OFFICE_ERROR_CODES.invoiceTemplateInUse);

      const unsetDefault = await rawRequest(
        `/offices/${officeId}/invoice-templates/${currentDefault.id}`,
        { method: "PATCH", body: { isDefault: false } }
      );
      expect(unsetDefault.status).toBe(409);
      const unsetErr = ApiErrorSchema.parse(unsetDefault.body);
      expect(unsetErr.error.code).toBe(OFFICE_ERROR_CODES.invoiceTemplateDefaultRequired);

      await api.office.invoiceTemplates.archive(officeId, target.id, { archived: true });
      const defaultArchived = await rawRequest(
        `/offices/${officeId}/invoice-templates/${target.id}/set-default`,
        { method: "POST" }
      );
      expect(defaultArchived.status).toBe(409);
      const archivedErr = ApiErrorSchema.parse(defaultArchived.body);
      expect(archivedErr.error.code).toBe(OFFICE_ERROR_CODES.recordArchived);

      const patchArchived = await rawRequest(
        `/offices/${officeId}/invoice-templates/${target.id}`,
        { method: "PATCH", body: { name: "Edited While Archived" } }
      );
      expect(patchArchived.status).toBe(409);
      const patchArchivedErr = ApiErrorSchema.parse(patchArchived.body);
      expect(patchArchivedErr.error.code).toBe(OFFICE_ERROR_CODES.recordArchived);
    });
  });
});
