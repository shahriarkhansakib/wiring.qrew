"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateInvoiceTemplateRequest,
  InvoiceTemplateDto,
  PublishInvoiceTemplateRequest,
  UpdateInvoiceNumberingRequest,
  UpdateInvoiceTemplateDraftRequest,
  UpdateInvoiceTemplateRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useInvoiceTemplates(tenantId: string, officeId: string) {
  return useQuery({
    queryKey: officeKeys.invoiceTemplates.list(tenantId, officeId),
    queryFn: ({ signal }) => api.office.invoiceTemplates.list(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

/**
 * One template with its working draft. Always refetched when a screen mounts: an editor must
 * never start from a cached `lockVersion`.
 */
export function useInvoiceTemplate(tenantId: string, officeId: string, templateId: string) {
  return useQuery({
    queryKey: officeKeys.invoiceTemplates.detail(tenantId, officeId, templateId),
    queryFn: ({ signal }) =>
      api.office.invoiceTemplates.get(tenantId, officeId, templateId, signal),
    enabled: Boolean(tenantId && officeId && templateId),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
}

export function useInvoiceTemplateVersions(
  tenantId: string,
  officeId: string,
  templateId: string,
) {
  return useQuery({
    queryKey: officeKeys.invoiceTemplates.versions(tenantId, officeId, templateId),
    queryFn: ({ signal }) =>
      api.office.invoiceTemplates.versions(tenantId, officeId, templateId, signal),
    enabled: Boolean(tenantId && officeId && templateId),
  });
}

export function useInvoiceTemplateVersion(
  tenantId: string,
  officeId: string,
  templateId: string,
  versionNo: number | null,
) {
  return useQuery({
    queryKey: officeKeys.invoiceTemplates.version(tenantId, officeId, templateId, versionNo ?? 0),
    queryFn: ({ signal }) =>
      api.office.invoiceTemplates.version(tenantId, officeId, templateId, versionNo ?? 0, signal),
    enabled: Boolean(tenantId && officeId && templateId && versionNo),
  });
}

export function useInvoiceNumberPreview(
  tenantId: string,
  officeId: string,
  templateId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: officeKeys.invoiceTemplates.numberPreview(tenantId, officeId, templateId),
    queryFn: ({ signal }) =>
      api.office.invoiceTemplates.previewNumbers(tenantId, officeId, templateId, signal),
    enabled: enabled && Boolean(tenantId && officeId && templateId),
  });
}

/** Writes refresh every template query of the office. */
function useTemplateMutation<TVariables, TResult>(
  tenantId: string,
  officeId: string,
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: officeKeys.invoiceTemplates.all(tenantId, officeId) }),
  });
}

export function useCreateInvoiceTemplate(tenantId: string, officeId: string) {
  return useTemplateMutation(tenantId, officeId, (body: CreateInvoiceTemplateRequest) =>
    api.office.invoiceTemplates.create(tenantId, officeId, body),
  );
}

export function useUpdateInvoiceTemplate(tenantId: string, officeId: string) {
  return useTemplateMutation(
    tenantId,
    officeId,
    ({ templateId, body }: { templateId: string; body: UpdateInvoiceTemplateRequest }) =>
      api.office.invoiceTemplates.update(tenantId, officeId, templateId, body),
  );
}

export function useArchiveInvoiceTemplate(tenantId: string, officeId: string) {
  return useTemplateMutation(tenantId, officeId, (templateId: string) =>
    api.office.invoiceTemplates.archive(tenantId, officeId, templateId),
  );
}

export function useRestoreInvoiceTemplate(tenantId: string, officeId: string) {
  return useTemplateMutation(tenantId, officeId, (templateId: string) =>
    api.office.invoiceTemplates.restore(tenantId, officeId, templateId),
  );
}

export function usePublishInvoiceTemplate(tenantId: string, officeId: string) {
  return useTemplateMutation(
    tenantId,
    officeId,
    ({ templateId, body }: { templateId: string; body: PublishInvoiceTemplateRequest }) =>
      api.office.invoiceTemplates.publish(tenantId, officeId, templateId, body),
  );
}

export function useSaveInvoiceNumbering(tenantId: string, officeId: string) {
  return useTemplateMutation(
    tenantId,
    officeId,
    ({ templateId, body }: { templateId: string; body: UpdateInvoiceNumberingRequest }) =>
      api.office.invoiceTemplates.saveNumbering(tenantId, officeId, templateId, body),
  );
}

/**
 * The autosave request. It does not invalidate the draft being edited (the editor holds newer
 * text); it writes the server's answer into the cache for the next reader.
 */
export function useSaveInvoiceTemplateDraft(
  tenantId: string,
  officeId: string,
  templateId: string,
) {
  const qc = useQueryClient();
  return (body: UpdateInvoiceTemplateDraftRequest): Promise<InvoiceTemplateDto> =>
    api.office.invoiceTemplates.saveDraft(tenantId, officeId, templateId, body).then((saved) => {
      qc.setQueryData(officeKeys.invoiceTemplates.detail(tenantId, officeId, templateId), saved);
      void qc.invalidateQueries({
        queryKey: officeKeys.invoiceTemplates.list(tenantId, officeId),
      });
      return saved;
    });
}
