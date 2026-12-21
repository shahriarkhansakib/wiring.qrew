import {
  InvoiceDtoSchema,
  InvoiceListDtoSchema,
  InvoicePreviewDtoSchema,
  InvoiceTemplateListDtoSchema,
  InvoiceTemplateUpgradeDtoSchema,
  type ApplyInvoiceTemplateUpgradeRequest,
  type CreateInvoiceRequest,
  type ListInvoicesQuery,
  type UpdateInvoiceRequest,
} from "@/contracts/qrew1/invoices";
import { apiFetch } from "../client";

function officeBase(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`;
}

function invoicePath(tenantId: string, officeId: string, invoiceId: string): string {
  return `${officeBase(tenantId, officeId)}/invoices/${encodeURIComponent(invoiceId)}`;
}

export const invoicesApi = {
  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/invoices */
  list(tenantId: string, officeId: string, query: Partial<ListInvoicesQuery> = {}, signal?: AbortSignal) {
    return apiFetch(`${officeBase(tenantId, officeId)}/invoices`, {
      query: { ...query },
      schema: InvoiceListDtoSchema,
      signal,
    });
  },
  get(tenantId: string, officeId: string, invoiceId: string, signal?: AbortSignal) {
    return apiFetch(invoicePath(tenantId, officeId, invoiceId), { schema: InvoiceDtoSchema, signal });
  },
  create(tenantId: string, officeId: string, body: CreateInvoiceRequest) {
    return apiFetch(`${officeBase(tenantId, officeId)}/invoices`, {
      method: "POST",
      body,
      schema: InvoiceDtoSchema,
    });
  },
  update(tenantId: string, officeId: string, invoiceId: string, body: UpdateInvoiceRequest) {
    return apiFetch(invoicePath(tenantId, officeId, invoiceId), {
      method: "PUT",
      body,
      schema: InvoiceDtoSchema,
    });
  },
  preview(tenantId: string, officeId: string, invoiceId: string, body: UpdateInvoiceRequest) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/preview`, {
      method: "POST",
      body,
      schema: InvoicePreviewDtoSchema,
    });
  },
  getTemplateUpgrade(tenantId: string, officeId: string, invoiceId: string, signal?: AbortSignal) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/template-upgrade`, {
      schema: InvoiceTemplateUpgradeDtoSchema,
      signal,
    });
  },
  applyTemplateUpgrade(
    tenantId: string,
    officeId: string,
    invoiceId: string,
    body: ApplyInvoiceTemplateUpgradeRequest,
  ) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/template-upgrade`, {
      method: "POST",
      body,
      schema: InvoiceDtoSchema,
    });
  },
  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/invoice-templates */
  listTemplates(tenantId: string, officeId: string, signal?: AbortSignal) {
    return apiFetch(`${officeBase(tenantId, officeId)}/invoice-templates`, {
      schema: InvoiceTemplateListDtoSchema,
      signal,
    });
  },
};
