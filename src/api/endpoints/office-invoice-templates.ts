import {
  InvoiceNumberPreviewDtoSchema,
  InvoiceTemplateDtoSchema,
  InvoiceTemplateListDtoSchema,
  InvoiceTemplateVersionDtoSchema,
  InvoiceTemplateVersionListDtoSchema,
  type CreateInvoiceTemplateRequest,
  type PublishInvoiceTemplateRequest,
  type UpdateInvoiceNumberingRequest,
  type UpdateInvoiceTemplateDraftRequest,
  type UpdateInvoiceTemplateRequest,
} from "@/contracts";
import { apiFetch } from "../client";
import { officeSetupPath, type SetupScope } from "../office-path";

export function createInvoiceTemplatesApi(scope: SetupScope) {
  const base = (tenantId: string, officeId: string) =>
    `${officeSetupPath(scope, tenantId, officeId)}/invoice-templates`;
  const item = (tenantId: string, officeId: string, templateId: string) =>
    `${base(tenantId, officeId)}/${encodeURIComponent(templateId)}`;

  return {
    list(tenantId: string, officeId: string, signal?: AbortSignal) {
      return apiFetch(base(tenantId, officeId), { schema: InvoiceTemplateListDtoSchema, signal });
    },
    get(tenantId: string, officeId: string, templateId: string, signal?: AbortSignal) {
      return apiFetch(item(tenantId, officeId, templateId), { schema: InvoiceTemplateDtoSchema, signal });
    },
    create(tenantId: string, officeId: string, body: CreateInvoiceTemplateRequest) {
      return apiFetch(base(tenantId, officeId), {
        method: "POST",
        body,
        schema: InvoiceTemplateDtoSchema,
      });
    },
    update(tenantId: string, officeId: string, templateId: string, body: UpdateInvoiceTemplateRequest) {
      return apiFetch(item(tenantId, officeId, templateId), {
        method: "PATCH",
        body,
        schema: InvoiceTemplateDtoSchema,
      });
    },
    saveDraft(
      tenantId: string,
      officeId: string,
      templateId: string,
      body: UpdateInvoiceTemplateDraftRequest,
    ) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/draft`, {
        method: "PUT",
        body,
        schema: InvoiceTemplateDtoSchema,
      });
    },
    publish(
      tenantId: string,
      officeId: string,
      templateId: string,
      body: PublishInvoiceTemplateRequest,
    ) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/publish`, {
        method: "POST",
        body,
        schema: InvoiceTemplateVersionDtoSchema,
      });
    },
    versions(tenantId: string, officeId: string, templateId: string, signal?: AbortSignal) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/versions`, {
        schema: InvoiceTemplateVersionListDtoSchema,
        signal,
      });
    },
    version(
      tenantId: string,
      officeId: string,
      templateId: string,
      versionNo: number,
      signal?: AbortSignal,
    ) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/versions/${versionNo}`, {
        schema: InvoiceTemplateVersionDtoSchema,
        signal,
      });
    },
    saveNumbering(
      tenantId: string,
      officeId: string,
      templateId: string,
      body: UpdateInvoiceNumberingRequest,
    ) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/numbering`, {
        method: "PUT",
        body,
        schema: InvoiceTemplateDtoSchema,
      });
    },
    previewNumbers(tenantId: string, officeId: string, templateId: string, signal?: AbortSignal) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/numbering/preview`, {
        schema: InvoiceNumberPreviewDtoSchema,
        signal,
      });
    },
    archive(tenantId: string, officeId: string, templateId: string) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/archive`, {
        method: "POST",
        schema: InvoiceTemplateDtoSchema,
      });
    },
    restore(tenantId: string, officeId: string, templateId: string) {
      return apiFetch(`${item(tenantId, officeId, templateId)}/restore`, {
        method: "POST",
        schema: InvoiceTemplateDtoSchema,
      });
    },
  };
}

export const officeInvoiceTemplatesApi = createInvoiceTemplatesApi("office");
