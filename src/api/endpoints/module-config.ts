import {
  CreateFieldDefinitionRequestSchema,
  EffectiveOfficeLabelsDtoSchema,
  FieldDefinitionDtoSchema,
  OfficeModuleConfigDtoSchema,
  TenantLabelsDtoSchema,
  TenantVocabularyDtoSchema,
  UpdateFieldDefinitionRequestSchema,
  UpdateOfficeModuleConfigRequestSchema,
  UpdateTenantLabelsRequestSchema,
  UpdateTenantVocabularyRequestSchema,
  type CreateFieldDefinitionRequest,
  type CustomFieldEntity,
  type OfficeModuleKey,
  type UpdateFieldDefinitionRequest,
  type UpdateOfficeModuleConfigRequest,
  type UpdateTenantLabelsRequest,
  type UpdateTenantVocabularyRequest,
} from "@/contracts";
import { z } from "zod";
import { apiFetch } from "../client";

const FieldDefinitionListSchema = z.array(FieldDefinitionDtoSchema);

export type ModuleConfigContextMode = "office" | "platform";

function officeModuleConfigPath(
  tenantId: string,
  officeId: string,
  moduleKey: OfficeModuleKey,
  context: ModuleConfigContextMode
): string {
  const tid = encodeURIComponent(tenantId);
  const oid = encodeURIComponent(officeId);
  const mk = encodeURIComponent(moduleKey);
  return context === "platform"
    ? `/platform/tenants/${tid}/offices/${oid}/modules/${mk}/config`
    : `/tenants/${tid}/offices/${oid}/modules/${mk}/config`;
}

function platformFieldsBase(tenantId: string, officeId: string): string {
  return `/platform/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/field-definitions`;
}

export const moduleConfigApi = {
  getPlatformTenantLabels: (tenantId: string, signal?: AbortSignal) =>
    apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/labels`, {
      schema: TenantLabelsDtoSchema,
      signal,
    }),

  updatePlatformTenantLabels: (tenantId: string, body: UpdateTenantLabelsRequest) => {
    const parsed = UpdateTenantLabelsRequestSchema.parse(body);
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/labels`, {
      method: "PUT",
      body: parsed,
      schema: TenantLabelsDtoSchema,
    });
  },

  getOfficeEffectiveLabels: (tenantId: string, officeId: string, signal?: AbortSignal) =>
    apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/labels`,
      {
        schema: EffectiveOfficeLabelsDtoSchema,
        signal,
      }
    ),

  getOfficeModuleConfig: (
    tenantId: string,
    officeId: string,
    moduleKey: OfficeModuleKey,
    context: ModuleConfigContextMode = "office",
    signal?: AbortSignal
  ) =>
    apiFetch(officeModuleConfigPath(tenantId, officeId, moduleKey, context), {
      schema: OfficeModuleConfigDtoSchema,
      signal,
    }),

  updateOfficeModuleConfig: (
    tenantId: string,
    officeId: string,
    moduleKey: OfficeModuleKey,
    body: UpdateOfficeModuleConfigRequest,
    context: ModuleConfigContextMode = "office"
  ) => {
    const parsed = UpdateOfficeModuleConfigRequestSchema.parse(body);
    return apiFetch(officeModuleConfigPath(tenantId, officeId, moduleKey, context), {
      method: "PUT",
      body: parsed,
      schema: OfficeModuleConfigDtoSchema,
    });
  },

  listPlatformFieldDefinitions: (
    tenantId: string,
    officeId: string,
    entity?: CustomFieldEntity,
    signal?: AbortSignal
  ) =>
    apiFetch(platformFieldsBase(tenantId, officeId), {
      query: entity ? { entity } : undefined,
      schema: FieldDefinitionListSchema,
      signal,
    }),

  createPlatformFieldDefinition: (
    tenantId: string,
    officeId: string,
    body: CreateFieldDefinitionRequest
  ) => {
    const parsed = CreateFieldDefinitionRequestSchema.parse(body);
    return apiFetch(platformFieldsBase(tenantId, officeId), {
      method: "POST",
      body: parsed,
      schema: FieldDefinitionDtoSchema,
    });
  },

  updatePlatformFieldDefinition: (
    tenantId: string,
    officeId: string,
    fieldId: string,
    body: UpdateFieldDefinitionRequest
  ) => {
    const parsed = UpdateFieldDefinitionRequestSchema.parse(body);
    return apiFetch(`${platformFieldsBase(tenantId, officeId)}/${encodeURIComponent(fieldId)}`, {
      method: "PATCH",
      body: parsed,
      schema: FieldDefinitionDtoSchema,
    });
  },

  retirePlatformFieldDefinition: (tenantId: string, officeId: string, fieldId: string) =>
    apiFetch(`${platformFieldsBase(tenantId, officeId)}/${encodeURIComponent(fieldId)}/retire`, {
      method: "POST",
      schema: FieldDefinitionDtoSchema,
    }),

  getTenantVocabulary: (
    tenantId: string,
    context: "tenant" | "platform" = "tenant",
    signal?: AbortSignal
  ) =>
    apiFetch(
      context === "platform"
        ? `/platform/tenants/${encodeURIComponent(tenantId)}/terms`
        : `/tenants/${encodeURIComponent(tenantId)}/terms`,
      {
        schema: TenantVocabularyDtoSchema,
        signal,
      }
    ),

  updatePlatformTenantVocabulary: (tenantId: string, body: UpdateTenantVocabularyRequest) => {
    const parsed = UpdateTenantVocabularyRequestSchema.parse(body);
    return apiFetch(`/platform/tenants/${encodeURIComponent(tenantId)}/terms`, {
      method: "PUT",
      body: parsed,
      schema: TenantVocabularyDtoSchema,
    });
  },
};
