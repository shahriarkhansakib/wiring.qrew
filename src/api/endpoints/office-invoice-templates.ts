import { z } from "zod";
import {
  InvoiceTemplateDtoSchema,
  InvoiceTemplateResourcesDtoSchema,
  type ArchiveInvoiceTemplateRequest,
  type CreateInvoiceTemplateRequest,
  type UpdateInvoiceTemplateRequest,
} from "@/contracts";
import { apiFetch } from "../client";

export const officeInvoiceTemplatesApi = {
  list(officeId: string, signal?: AbortSignal) {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/invoice-templates`, {
      schema: z.array(InvoiceTemplateDtoSchema),
      signal,
    });
  },
  resources(officeId: string, signal?: AbortSignal) {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/invoice-templates/resources`, {
      schema: InvoiceTemplateResourcesDtoSchema,
      signal,
    });
  },
  create(officeId: string, body: CreateInvoiceTemplateRequest) {
    return apiFetch(`/offices/${encodeURIComponent(officeId)}/invoice-templates`, {
      method: "POST",
      body,
      schema: InvoiceTemplateDtoSchema,
    });
  },
  update(officeId: string, templateId: string, body: UpdateInvoiceTemplateRequest) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/invoice-templates/${encodeURIComponent(templateId)}`,
      {
        method: "PATCH",
        body,
        schema: InvoiceTemplateDtoSchema,
      }
    );
  },
  duplicate(officeId: string, templateId: string) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/invoice-templates/${encodeURIComponent(templateId)}/duplicate`,
      {
        method: "POST",
        schema: InvoiceTemplateDtoSchema,
      }
    );
  },
  setDefault(officeId: string, templateId: string) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/invoice-templates/${encodeURIComponent(templateId)}/set-default`,
      {
        method: "POST",
        schema: InvoiceTemplateDtoSchema,
      }
    );
  },
  archive(officeId: string, templateId: string, body: ArchiveInvoiceTemplateRequest) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/invoice-templates/${encodeURIComponent(templateId)}/archive`,
      {
        method: "POST",
        body,
        schema: InvoiceTemplateDtoSchema,
      }
    );
  },
  delete(officeId: string, templateId: string) {
    return apiFetch(
      `/offices/${encodeURIComponent(officeId)}/invoice-templates/${encodeURIComponent(templateId)}`,
      {
        method: "DELETE",
        schema: null,
      }
    );
  },
};
