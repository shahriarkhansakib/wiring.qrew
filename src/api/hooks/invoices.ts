"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateInvoiceRequest,
  CreateInvoiceRevisionRequest,
  InvoiceDto,
  InvoicePdfQuery,
  IssueInvoiceRequest,
  ListInvoicesQuery,
  PreviewInvoiceRevisionRequest,
  UpdateInvoiceRequest,
  VoidInvoiceRequest,
} from "@/contracts/qrew1/invoices";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useInvoices(
  tenantId: string,
  officeId: string,
  query: Partial<ListInvoicesQuery> = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.invoices.list(tenantId, officeId, query),
    queryFn: ({ signal }) => api.invoices.list(tenantId, officeId, query, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useInvoice(
  tenantId: string,
  officeId: string,
  invoiceId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.invoices.detail(tenantId, officeId, invoiceId),
    queryFn: ({ signal }) => api.invoices.get(tenantId, officeId, invoiceId, signal),
    enabled: Boolean(tenantId && officeId && invoiceId) && (options?.enabled ?? true),
    // The editor owns the document while it is open; a background refetch must not replace it.
    refetchOnWindowFocus: false,
  });
}

/** `lockVersion` is part of the key: a save may move the draft behind or onto a new version. */
export function useInvoiceTemplateUpgrade(
  tenantId: string,
  officeId: string,
  invoiceId: string,
  lockVersion: number,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.invoices.upgrade(tenantId, officeId, invoiceId, lockVersion),
    queryFn: ({ signal }) => api.invoices.getTemplateUpgrade(tenantId, officeId, invoiceId, signal),
    enabled: Boolean(tenantId && officeId && invoiceId) && (options?.enabled ?? true),
    retry: false,
    placeholderData: keepPreviousData,
  });
}

export function useCreateInvoice(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateInvoiceRequest) => api.invoices.create(tenantId, officeId, body),
    onSuccess: (created) => {
      qc.setQueryData(queryKeys.invoices.detail(tenantId, officeId, created.id), created);
      void qc.invalidateQueries({ queryKey: queryKeys.invoices.lists(tenantId, officeId) });
    },
  });
}

/** Puts a saved draft in the cache without refetching the open editor. */
function useStoreInvoice(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return (saved: InvoiceDto) => {
    qc.setQueryData(queryKeys.invoices.detail(tenantId, officeId, saved.id), saved);
    void qc.invalidateQueries({ queryKey: queryKeys.invoices.lists(tenantId, officeId) });
  };
}

export function useUpdateInvoice(tenantId: string, officeId: string, invoiceId: string) {
  const store = useStoreInvoice(tenantId, officeId);
  return useMutation({
    mutationFn: (body: UpdateInvoiceRequest) =>
      api.invoices.update(tenantId, officeId, invoiceId, body),
    onSuccess: store,
  });
}

export function useApplyTemplateUpgrade(tenantId: string, officeId: string, invoiceId: string) {
  const store = useStoreInvoice(tenantId, officeId);
  return useMutation({
    mutationFn: (lockVersion: number) =>
      api.invoices.applyTemplateUpgrade(tenantId, officeId, invoiceId, { lockVersion }),
    onSuccess: store,
  });
}

function useInvalidateInvoiceLifecycle(tenantId: string, officeId: string, invoiceId: string) {
  const qc = useQueryClient();
  const store = useStoreInvoice(tenantId, officeId);
  return (saved: InvoiceDto) => {
    store(saved);
    void qc.invalidateQueries({ queryKey: queryKeys.invoices.revisions(tenantId, officeId, invoiceId) });
    void qc.invalidateQueries({ queryKey: queryKeys.finances.all(tenantId, officeId) });
  };
}

export function useIssueInvoice(tenantId: string, officeId: string, invoiceId: string) {
  const onSuccess = useInvalidateInvoiceLifecycle(tenantId, officeId, invoiceId);
  return useMutation({
    mutationFn: (body: IssueInvoiceRequest) => api.invoices.issue(tenantId, officeId, invoiceId, body),
    onSuccess,
  });
}

export function useVoidInvoice(tenantId: string, officeId: string, invoiceId: string) {
  const onSuccess = useInvalidateInvoiceLifecycle(tenantId, officeId, invoiceId);
  return useMutation({
    mutationFn: (body: VoidInvoiceRequest) => api.invoices.void(tenantId, officeId, invoiceId, body),
    onSuccess,
  });
}

export function usePreviewInvoiceRevision(tenantId: string, officeId: string, invoiceId: string) {
  return useMutation({
    mutationFn: (body: PreviewInvoiceRevisionRequest) =>
      api.invoices.previewRevision(tenantId, officeId, invoiceId, body),
  });
}

export function useCreateInvoiceRevision(tenantId: string, officeId: string, invoiceId: string) {
  const onSuccess = useInvalidateInvoiceLifecycle(tenantId, officeId, invoiceId);
  return useMutation({
    mutationFn: (body: CreateInvoiceRevisionRequest) =>
      api.invoices.createRevision(tenantId, officeId, invoiceId, body),
    onSuccess,
  });
}

export function useInvoiceRevisions(
  tenantId: string,
  officeId: string,
  invoiceId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.invoices.revisions(tenantId, officeId, invoiceId),
    queryFn: ({ signal }) => api.invoices.listRevisions(tenantId, officeId, invoiceId, signal),
    enabled: Boolean(tenantId && officeId && invoiceId) && (options?.enabled ?? true),
  });
}

export function useInvoiceRevision(
  tenantId: string,
  officeId: string,
  invoiceId: string,
  revisionNo: number | null,
  options?: { enabled?: boolean },
) {
  const hasRevision = typeof revisionNo === "number" && revisionNo >= 0;
  return useQuery({
    queryKey: queryKeys.invoices.revision(tenantId, officeId, invoiceId, revisionNo ?? -1),
    queryFn: ({ signal }) => api.invoices.getRevision(tenantId, officeId, invoiceId, revisionNo!, signal),
    enabled: Boolean(tenantId && officeId && invoiceId && hasRevision) && (options?.enabled ?? true),
  });
}

export function useDownloadInvoicePdf(tenantId: string, officeId: string, invoiceId: string) {
  return useMutation({
    mutationFn: (query: InvoicePdfQuery = {}) =>
      api.invoices.exportPdf(tenantId, officeId, invoiceId, query),
  });
}
