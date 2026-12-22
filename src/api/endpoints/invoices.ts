import {
  InvoiceDtoSchema,
  InvoiceListDtoSchema,
  InvoicePreviewDtoSchema,
  InvoiceRevisionDtoSchema,
  InvoiceRevisionListDtoSchema,
  InvoiceRevisionPreviewDtoSchema,
  InvoiceTemplateUpgradeDtoSchema,
  type ApplyInvoiceTemplateUpgradeRequest,
  type CreateInvoiceRequest,
  type CreateInvoiceRevisionRequest,
  type InvoicePdfQuery,
  type IssueInvoiceRequest,
  type ListInvoicesQuery,
  type PreviewInvoiceRevisionRequest,
  type UpdateInvoiceRequest,
  type VoidInvoiceRequest,
} from "@/contracts/qrew1/invoices";
import { apiFetch, apiFetchBinary } from "../client";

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
  issue(tenantId: string, officeId: string, invoiceId: string, body: IssueInvoiceRequest) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/issue`, {
      method: "POST",
      body,
      schema: InvoiceDtoSchema,
    });
  },
  void(tenantId: string, officeId: string, invoiceId: string, body: VoidInvoiceRequest) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/void`, {
      method: "POST",
      body,
      schema: InvoiceDtoSchema,
    });
  },
  previewRevision(
    tenantId: string,
    officeId: string,
    invoiceId: string,
    body: PreviewInvoiceRevisionRequest,
  ) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/revisions/preview`, {
      method: "POST",
      body,
      schema: InvoiceRevisionPreviewDtoSchema,
    });
  },
  createRevision(
    tenantId: string,
    officeId: string,
    invoiceId: string,
    body: CreateInvoiceRevisionRequest,
  ) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/revisions`, {
      method: "POST",
      body,
      schema: InvoiceDtoSchema,
    });
  },
  listRevisions(tenantId: string, officeId: string, invoiceId: string, signal?: AbortSignal) {
    return apiFetch(`${invoicePath(tenantId, officeId, invoiceId)}/revisions`, {
      schema: InvoiceRevisionListDtoSchema,
      signal,
    });
  },
  getRevision(
    tenantId: string,
    officeId: string,
    invoiceId: string,
    revisionNo: number,
    signal?: AbortSignal,
  ) {
    return apiFetch(
      `${invoicePath(tenantId, officeId, invoiceId)}/revisions/${encodeURIComponent(String(revisionNo))}`,
      { schema: InvoiceRevisionDtoSchema, signal },
    );
  },
  exportPdf(
    tenantId: string,
    officeId: string,
    invoiceId: string,
    query: InvoicePdfQuery = {},
    signal?: AbortSignal,
  ) {
    return apiFetchBinary(`${invoicePath(tenantId, officeId, invoiceId)}/pdf`, {
      accept: "application/pdf",
      query: query.revision !== undefined ? { revision: query.revision } : undefined,
      signal,
    });
  },
};
