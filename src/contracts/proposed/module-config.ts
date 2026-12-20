// @upstream shahriarkhansakib/Qrew#94
import { z } from "zod";
import { CustomFieldEntitySchema } from "../qrew1/commerce";
import { UuidV7Schema } from "../qrew1/common";
import { OfficeModuleKeySchema } from "../qrew1/modules";

export const LabelStringSchema = z.string().trim().min(1).max(60);

export const TenantLabelsInputSchema = z.strictObject({
  tenant: LabelStringSchema.optional(),
  tenants: LabelStringSchema.optional(),
  office: LabelStringSchema.optional(),
  offices: LabelStringSchema.optional(),
  member: LabelStringSchema.optional(),
  members: LabelStringSchema.optional(),
});
export type TenantLabelsInput = z.infer<typeof TenantLabelsInputSchema>;

export const ResolvedTenantLabelsSchema = z.object({
  tenant: z.string(),
  tenants: z.string(),
  office: z.string(),
  offices: z.string(),
  member: z.string(),
  members: z.string(),
});
export type ResolvedTenantLabels = z.infer<typeof ResolvedTenantLabelsSchema>;

export const TenantLabelsDtoSchema = z.object({
  tenantId: UuidV7Schema,
  version: z.number().int().min(1),
  labels: TenantLabelsInputSchema,
  effectiveLabels: ResolvedTenantLabelsSchema,
  updatedAt: z.string(),
});
export type TenantLabelsDto = z.infer<typeof TenantLabelsDtoSchema>;

export const UpdateTenantLabelsRequestSchema = z.strictObject({
  expectedVersion: z.number().int().min(1),
  labels: TenantLabelsInputSchema,
});
export type UpdateTenantLabelsRequest = z.infer<typeof UpdateTenantLabelsRequestSchema>;

export const ModuleLabelsInputSchema = z.strictObject({
  navLabel: LabelStringSchema.optional(),
  singular: LabelStringSchema.optional(),
  plural: LabelStringSchema.optional(),
  statusLabels: z.record(z.string().min(1).max(40), LabelStringSchema).optional(),
});
export type ModuleLabelsInput = z.infer<typeof ModuleLabelsInputSchema>;

export const ResolvedModuleLabelsSchema = z.object({
  navLabel: z.string(),
  singular: z.string(),
  plural: z.string(),
  statusLabels: z.record(z.string(), z.string()),
});
export type ResolvedModuleLabels = z.infer<typeof ResolvedModuleLabelsSchema>;

export const OrdersModuleSettingsSchema = z.strictObject({
  numberPrefix: z
    .string()
    .trim()
    .min(1)
    .max(16)
    .regex(/^[A-Za-z0-9_-]+$/, "Prefix may only contain letters, numbers, hyphens, and underscores"),
  defaultDeliveryFeeMinor: z.number().int().min(0).max(1_000_000_000),
});
export type OrdersModuleSettings = z.infer<typeof OrdersModuleSettingsSchema>;

export const InventoryModuleSettingsSchema = z.strictObject({
  defaultLowStockThreshold: z.number().int().min(0).max(1_000_000),
});
export type InventoryModuleSettings = z.infer<typeof InventoryModuleSettingsSchema>;

export const OfficeModuleConfigDtoSchema = z.object({
  tenantId: UuidV7Schema,
  officeId: UuidV7Schema,
  moduleKey: OfficeModuleKeySchema,
  version: z.number().int().min(1),
  labels: ModuleLabelsInputSchema,
  effectiveLabels: ResolvedModuleLabelsSchema,
  settings: z.record(z.string(), z.unknown()),
  customFieldEntities: z.array(CustomFieldEntitySchema),
  updatedAt: z.string(),
});
export type OfficeModuleConfigDto = z.infer<typeof OfficeModuleConfigDtoSchema>;

export const UpdateOfficeModuleConfigRequestSchema = z
  .strictObject({
    expectedVersion: z.number().int().min(1),
    labels: ModuleLabelsInputSchema.optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
  })
  .refine(
    (body) => body.labels !== undefined || body.settings !== undefined,
    "Provide labels or settings to update"
  );
export type UpdateOfficeModuleConfigRequest = z.infer<typeof UpdateOfficeModuleConfigRequestSchema>;

export const OfficeEffectiveLabelsDtoSchema = z.object({
  tenantId: UuidV7Schema,
  officeId: UuidV7Schema,
  tenantLabels: ResolvedTenantLabelsSchema,
  moduleLabels: z.record(OfficeModuleKeySchema, ResolvedModuleLabelsSchema),
});
export type OfficeEffectiveLabelsDto = z.infer<typeof OfficeEffectiveLabelsDtoSchema>;
