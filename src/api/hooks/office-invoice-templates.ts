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
import { officeSetupApi } from "../endpoints/office-setup";
import { setupQueryKey, useSetupScope } from "../setup-scope";
import { officeKeys } from "../query-keys";

export function useInvoiceTemplates(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, officeKeys.invoiceTemplates.list(tenantId, officeId)),
    queryFn: ({ signal }) => officeSetupApi[scope].invoiceTemplates.list(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId),
  });
}

/**
 * One template with its working draft. Always refetched when a screen mounts: an editor must
 * never start from a cached `lockVersion`.
 */
export function useInvoiceTemplate(tenantId: string, officeId: string, templateId: string) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, officeKeys.invoiceTemplates.detail(tenantId, officeId, templateId)),
    queryFn: ({ signal }) =>
      officeSetupApi[scope].invoiceTemplates.get(tenantId, officeId, templateId, signal),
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
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, officeKeys.invoiceTemplates.versions(tenantId, officeId, templateId)),
    queryFn: ({ signal }) =>
      officeSetupApi[scope].invoiceTemplates.versions(tenantId, officeId, templateId, signal),
    enabled: Boolean(tenantId && officeId && templateId),
  });
}

export function useInvoiceTemplateVersion(
  tenantId: string,
  officeId: string,
  templateId: string,
  versionNo: number | null,
) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, officeKeys.invoiceTemplates.version(tenantId, officeId, templateId, versionNo ?? 0)),
    queryFn: ({ signal }) =>
      officeSetupApi[scope].invoiceTemplates.version(tenantId, officeId, templateId, versionNo ?? 0, signal),
    enabled: Boolean(tenantId && officeId && templateId && versionNo),
  });
}

export function useInvoiceNumberPreview(
  tenantId: string,
  officeId: string,
  templateId: string,
  enabled = true,
) {
  const scope = useSetupScope();
  return useQuery({
    queryKey: setupQueryKey(scope, officeKeys.invoiceTemplates.numberPreview(tenantId, officeId, templateId)),
    queryFn: ({ signal }) =>
      officeSetupApi[scope].invoiceTemplates.previewNumbers(tenantId, officeId, templateId, signal),
    enabled: enabled && Boolean(tenantId && officeId && templateId),
  });
}

/** Writes refresh every template query of the office. */
function useTemplateMutation<TVariables, TResult>(
  tenantId: string,
  officeId: string,
  mutationFn: (variables: TVariables) => Promise<TResult>,
) {
  const scope = useSetupScope();
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: setupQueryKey(scope, officeKeys.invoiceTemplates.all(tenantId, officeId)) }),
  });
}

export function useCreateInvoiceTemplate(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useTemplateMutation(tenantId, officeId, (body: CreateInvoiceTemplateRequest) =>
    officeSetupApi[scope].invoiceTemplates.create(tenantId, officeId, body),
  );
}

export function useUpdateInvoiceTemplate(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useTemplateMutation(
    tenantId,
    officeId,
    ({ templateId, body }: { templateId: string; body: UpdateInvoiceTemplateRequest }) =>
      officeSetupApi[scope].invoiceTemplates.update(tenantId, officeId, templateId, body),
  );
}

export function useArchiveInvoiceTemplate(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useTemplateMutation(tenantId, officeId, (templateId: string) =>
    officeSetupApi[scope].invoiceTemplates.archive(tenantId, officeId, templateId),
  );
}

export function useRestoreInvoiceTemplate(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useTemplateMutation(tenantId, officeId, (templateId: string) =>
    officeSetupApi[scope].invoiceTemplates.restore(tenantId, officeId, templateId),
  );
}

export function usePublishInvoiceTemplate(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useTemplateMutation(
    tenantId,
    officeId,
    ({ templateId, body }: { templateId: string; body: PublishInvoiceTemplateRequest }) =>
      officeSetupApi[scope].invoiceTemplates.publish(tenantId, officeId, templateId, body),
  );
}

export function useSaveInvoiceNumbering(tenantId: string, officeId: string) {
  const scope = useSetupScope();
  return useTemplateMutation(
    tenantId,
    officeId,
    ({ templateId, body }: { templateId: string; body: UpdateInvoiceNumberingRequest }) =>
      officeSetupApi[scope].invoiceTemplates.saveNumbering(tenantId, officeId, templateId, body),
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
  const scope = useSetupScope();
  const qc = useQueryClient();
  return (body: UpdateInvoiceTemplateDraftRequest): Promise<InvoiceTemplateDto> =>
    officeSetupApi[scope].invoiceTemplates.saveDraft(tenantId, officeId, templateId, body).then((saved) => {
      qc.setQueryData(setupQueryKey(scope, officeKeys.invoiceTemplates.detail(tenantId, officeId, templateId)), saved);
      void qc.invalidateQueries({
        queryKey: setupQueryKey(scope, officeKeys.invoiceTemplates.list(tenantId, officeId)),
      });
      return saved;
    });
}
