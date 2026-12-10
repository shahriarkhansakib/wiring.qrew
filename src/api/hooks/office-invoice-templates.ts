"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ArchiveInvoiceTemplateRequest,
  CreateInvoiceTemplateRequest,
  UpdateInvoiceTemplateRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeInvoiceTemplates(officeId: string) {
  return useQuery({
    queryKey: officeKeys.invoiceTemplates.list(officeId),
    queryFn: ({ signal }) => api.office.invoiceTemplates.list(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useOfficeInvoiceTemplateResources(officeId: string) {
  return useQuery({
    queryKey: officeKeys.invoiceTemplates.resources(officeId),
    queryFn: ({ signal }) => api.office.invoiceTemplates.resources(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useCreateInvoiceTemplate(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateInvoiceTemplateRequest) =>
      api.office.invoiceTemplates.create(officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.invoiceTemplates.all(officeId) });
    },
  });
}

export function useUpdateInvoiceTemplate(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      templateId,
      body,
    }: {
      templateId: string;
      body: UpdateInvoiceTemplateRequest;
    }) => api.office.invoiceTemplates.update(officeId, templateId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.invoiceTemplates.all(officeId) });
    },
  });
}

export function useDuplicateInvoiceTemplate(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (templateId: string) => api.office.invoiceTemplates.duplicate(officeId, templateId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.invoiceTemplates.all(officeId) });
    },
  });
}

export function useSetDefaultInvoiceTemplate(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (templateId: string) => api.office.invoiceTemplates.setDefault(officeId, templateId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.invoiceTemplates.all(officeId) });
    },
  });
}

export function useArchiveInvoiceTemplate(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      templateId,
      body,
    }: {
      templateId: string;
      body: ArchiveInvoiceTemplateRequest;
    }) => api.office.invoiceTemplates.archive(officeId, templateId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.invoiceTemplates.all(officeId) });
    },
  });
}

export function useDeleteInvoiceTemplate(officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (templateId: string) => api.office.invoiceTemplates.delete(officeId, templateId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: officeKeys.invoiceTemplates.all(officeId) });
    },
  });
}
