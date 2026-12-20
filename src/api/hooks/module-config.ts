import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateFieldDefinitionRequest,
  CustomFieldEntity,
  OfficeModuleKey,
  UpdateFieldDefinitionRequest,
  UpdateOfficeModuleConfigRequest,
  UpdateTenantLabelsRequest,
  UpdateTenantVocabularyRequest,
} from "@/contracts";
import { moduleConfigApi, type ModuleConfigContextMode } from "../endpoints/module-config";
import { officeKeys, queryKeys } from "../query-keys";

export function usePlatformTenantLabels(tenantId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.platform.tenants.labels(tenantId),
    queryFn: ({ signal }) => moduleConfigApi.getPlatformTenantLabels(tenantId, signal),
    enabled: Boolean(tenantId) && (options?.enabled ?? true),
  });
}

export function useUpdatePlatformTenantLabels(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateTenantLabelsRequest) =>
      moduleConfigApi.updatePlatformTenantLabels(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.labels(tenantId) });
      void qc.invalidateQueries({ queryKey: ["tenants", tenantId, "offices"] });
      void qc.invalidateQueries({ queryKey: ["platform", "tenants", tenantId, "offices"] });
    },
  });
}

export function useOfficeEffectiveLabels(
  tenantId: string,
  officeId: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: officeKeys.modules.labels(tenantId, officeId),
    queryFn: ({ signal }) => moduleConfigApi.getOfficeEffectiveLabels(tenantId, officeId, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useOfficeModuleConfig(
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey,
  context: ModuleConfigContextMode = "office",
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey:
      context === "platform"
        ? queryKeys.platform.tenants.officeModuleConfig(tenantId, officeId, moduleKey)
        : officeKeys.modules.config(tenantId, officeId, moduleKey),
    queryFn: ({ signal }) =>
      moduleConfigApi.getOfficeModuleConfig(tenantId, officeId, moduleKey, context, signal),
    enabled: Boolean(tenantId && officeId && moduleKey) && (options?.enabled ?? true),
  });
}

export function useUpdateOfficeModuleConfig(
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey,
  context: ModuleConfigContextMode = "office"
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficeModuleConfigRequest) =>
      moduleConfigApi.updateOfficeModuleConfig(tenantId, officeId, moduleKey, body, context),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: officeKeys.modules.config(tenantId, officeId, moduleKey),
      });
      void qc.invalidateQueries({
        queryKey: queryKeys.platform.tenants.officeModuleConfig(tenantId, officeId, moduleKey),
      });
      void qc.invalidateQueries({
        queryKey: officeKeys.modules.labels(tenantId, officeId),
      });
    },
  });
}

export function usePlatformFieldDefinitions(
  tenantId: string,
  officeId: string,
  entity?: CustomFieldEntity,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.platform.tenants.officeFieldDefinitions(tenantId, officeId, entity),
    queryFn: ({ signal }) =>
      moduleConfigApi.listPlatformFieldDefinitions(tenantId, officeId, entity, signal),
    enabled: Boolean(tenantId && officeId) && (options?.enabled ?? true),
  });
}

export function useCreatePlatformFieldDefinition(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateFieldDefinitionRequest) =>
      moduleConfigApi.createPlatformFieldDefinition(tenantId, officeId, body),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["platform", "tenants", tenantId, "offices", officeId, "field-definitions"],
      });
      void qc.invalidateQueries({
        queryKey: ["commerce", tenantId, officeId, "field-definitions"],
      });
    },
  });
}

export function useUpdatePlatformFieldDefinition(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ fieldId, body }: { fieldId: string; body: UpdateFieldDefinitionRequest }) =>
      moduleConfigApi.updatePlatformFieldDefinition(tenantId, officeId, fieldId, body),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["platform", "tenants", tenantId, "offices", officeId, "field-definitions"],
      });
      void qc.invalidateQueries({
        queryKey: ["commerce", tenantId, officeId, "field-definitions"],
      });
    },
  });
}

export function useRetirePlatformFieldDefinition(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fieldId: string) =>
      moduleConfigApi.retirePlatformFieldDefinition(tenantId, officeId, fieldId),
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ["platform", "tenants", tenantId, "offices", officeId, "field-definitions"],
      });
      void qc.invalidateQueries({
        queryKey: ["commerce", tenantId, officeId, "field-definitions"],
      });
    },
  });
}

export function useTenantVocabulary(
  tenantId: string,
  context: "tenant" | "platform" = "tenant",
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey:
      context === "platform"
        ? queryKeys.platform.tenants.terms(tenantId)
        : queryKeys.tenant.terms(tenantId),
    queryFn: ({ signal }) => moduleConfigApi.getTenantVocabulary(tenantId, context, signal),
    enabled: Boolean(tenantId) && (options?.enabled ?? true),
  });
}

export function useUpdatePlatformTenantVocabulary(tenantId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateTenantVocabularyRequest) =>
      moduleConfigApi.updatePlatformTenantVocabulary(tenantId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.platform.tenants.terms(tenantId) });
      void qc.invalidateQueries({ queryKey: queryKeys.tenant.terms(tenantId) });
    },
  });
}
