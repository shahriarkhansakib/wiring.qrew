import {
  CreateFieldDefinitionRequestSchema,
  FieldDefinitionDtoSchema,
  OfficeEffectiveLabelsDtoSchema,
  OfficeModuleConfigDtoSchema,
  TenantLabelsDtoSchema,
  UpdateFieldDefinitionRequestSchema,
  UpdateOfficeModuleConfigRequestSchema,
  UpdateTenantLabelsRequestSchema,
  type CreateFieldDefinitionRequest,
  type CustomFieldEntity,
  type OfficeModuleKey,
  type UpdateFieldDefinitionRequest,
  type UpdateOfficeModuleConfigRequest,
  type UpdateTenantLabelsRequest,
} from "@/contracts";
import { z } from "zod";
import { apiFetch } from "../client";

const FieldDefinitionListSchema = z.array(FieldDefinitionDtoSchema);

export type ModuleConfigContextMode = "office" | "platform";

function tenantLabelsPath(tenantId: string, context: "tenant" | "platform"): string {
  const tid = encodeURIComponent(tenantId);
  return context === "platform" ? `/platform/tenants/${tid}/labels` : `/tenants/${tid}/labels`;
}

function officeLabelsPath(
  tenantId: string,
  officeId: string,
  context: ModuleConfigContextMode
): string {
  const tid = encodeURIComponent(tenantId);
  const oid = encodeURIComponent(officeId);
  return context === "platform"
    ? `/platform/tenants/${tid}/offices/${oid}/labels`
    : `/tenants/${tid}/offices/${oid}/labels`;
}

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
  getTenantLabels: (
    tenantId: string,
    context: "tenant" | "platform" = "tenant",
    signal?: AbortSignal
  ) =>
    apiFetch(tenantLabelsPath(tenantId, context), {
      schema: TenantLabelsDtoSchema,
      signal,
    }),

  updateTenantLabels: (
    tenantId: string,
    body: UpdateTenantLabelsRequest,
    context: "tenant" | "platform" = "platform"
  ) => {
    const parsed = UpdateTenantLabelsRequestSchema.parse(body);
    return apiFetch(tenantLabelsPath(tenantId, context), {
      method: "PUT",
      body: parsed,
      schema: TenantLabelsDtoSchema,
    });
  },

  getOfficeEffectiveLabels: (
    tenantId: string,
    officeId: string,
    context: ModuleConfigContextMode = "office",
    signal?: AbortSignal
  ) =>
    apiFetch(officeLabelsPath(tenantId, officeId, context), {
      schema: OfficeEffectiveLabelsDtoSchema,
      signal,
    }),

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
    apiFetch(
      `${platformFieldsBase(tenantId, officeId)}/${encodeURIComponent(fieldId)}/retire`,
      {
        method: "POST",
        schema: FieldDefinitionDtoSchema,
      }
    ),
};
