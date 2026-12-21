"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateInvoiceRequest,
  InvoiceDto,
  ListInvoicesQuery,
  UpdateInvoiceRequest,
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

export function useInvoiceTemplateChoices(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.invoices.templates(tenantId, officeId),
    queryFn: ({ signal }) => api.invoices.listTemplates(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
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
