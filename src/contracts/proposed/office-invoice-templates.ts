// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office Invoice Templates & Token Pool contract (Issue #76).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { CurrencyCodeSchema } from "./currency";
import { OfficeRouteParamsSchema } from "./office-common";

export const InvoiceTemplateStatusSchema = z.enum(["Active", "Archived"]);
export type InvoiceTemplateStatus = z.infer<typeof InvoiceTemplateStatusSchema>;

export const TemplateHeaderFieldDtoSchema = z
  .object({
    key: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(120),
    value: z.string().max(500),
  })
  .strict();

export type TemplateHeaderFieldDto = z.infer<typeof TemplateHeaderFieldDtoSchema>;

export const HeaderGridCellDtoSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    row: z.int().min(0).max(100),
    col: z.int().min(0).max(10),
    colspan: z.int().min(1).max(10),
    rowspan: z.int().min(1).max(20),
    key: z.string().max(80).optional(),
    label: z.string().max(120).optional(),
    value: z.string().max(500).optional(),
    empty: z.boolean().optional(),
  })
  .strict();

export type HeaderGridCellDto = z.infer<typeof HeaderGridCellDtoSchema>;

export const HeaderGridDtoSchema = z
  .object({
    colsCount: z.int().min(1).max(5),
    rowsCount: z.int().min(1).max(100),
    cells: z.array(HeaderGridCellDtoSchema),
  })
  .strict();

export type HeaderGridDto = z.infer<typeof HeaderGridDtoSchema>;

export const TemplateRowDtoSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    token: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(240),
    equation: z.string().max(500),
    sl: z.int().min(0).max(10000).optional(),
    editable: z.string().max(60).optional(),
  })
  .strict();

export type TemplateRowDto = z.infer<typeof TemplateRowDtoSchema>;

export const TemplateChargeDtoSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    token: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(240),
    equation: z.string().max(500),
    editable: z.string().max(60).optional(),
  })
  .strict();

export type TemplateChargeDto = z.infer<typeof TemplateChargeDtoSchema>;

export const TemplateSubtotalDtoSchema = z
  .object({
    token: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(160),
    equation: z.string().max(500),
  })
  .strict();

export const TemplateSectionDtoSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(200),
    color: z.string().max(40).optional(),
    rows: z.array(TemplateRowDtoSchema),
    charges: z.array(TemplateChargeDtoSchema).optional(),
    subtotal: TemplateSubtotalDtoSchema,
  })
  .strict();

export type TemplateSectionDto = z.infer<typeof TemplateSectionDtoSchema>;

export const TemplateGrandTotalDtoSchema = z
  .object({
    token: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(160),
    equation: z.string().max(500),
  })
  .strict();

export const InvoiceTemplateDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  tenantId: UuidV7Schema,
  name: z.string().trim().min(1).max(120),
  type: z.string().max(40).optional(),
  description: z.string().max(400).optional(),
  code: z.string().trim().min(1).max(80),
  tag: z.string().max(40).optional(),
  status: InvoiceTemplateStatusSchema,
  isDefault: z.boolean(),
  currency: CurrencyCodeSchema,
  currencySymbol: z.string().min(1).max(8),
  clientName: z.string().max(200).optional(),
  clientCode: z.string().max(80).optional(),
  billingTerms: z.string().max(120).optional(),
  sourceFileId: z.string().max(100).nullable().optional(),
  sourceFileType: z.string().max(60).nullable().optional(),
  createdAt: z.string().min(1).max(40),
  updatedAt: z.string().min(1).max(40),
  headerFields: z.array(TemplateHeaderFieldDtoSchema).optional(),
  headerGrid: HeaderGridDtoSchema.optional(),
  globalConstants: z.record(z.string(), z.number().finite()),
  localConstants: z.record(z.string(), z.number().finite()),
  sections: z.array(TemplateSectionDtoSchema),
  grandTotal: TemplateGrandTotalDtoSchema,
});

export type InvoiceTemplateDto = z.infer<typeof InvoiceTemplateDtoSchema>;

export const PremadeDeliverableDtoSchema = z.object({
  token: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(200),
  equation: z.string().max(500),
  category: z.string().trim().min(1).max(100),
});

export type PremadeDeliverableDto = z.infer<typeof PremadeDeliverableDtoSchema>;

export const OperationalDeliverableDtoSchema = z.object({
  name: z.string().trim().min(1).max(200),
  token: z.string().trim().min(1).max(80),
  equation: z.string().max(500),
});

export const OperationalFilePresetDtoSchema = z.object({
  id: UuidV7Schema,
  type: z.string().trim().min(1).max(60),
  fileCode: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(240),
  officeId: UuidV7Schema,
  tenantId: UuidV7Schema,
  clientName: z.string().max(200),
  clientCode: z.string().max(80),
  billingTerms: z.string().max(120),
  status: z.string().max(60),
  vesselName: z.string().max(200).optional(),
  portCall: z.string().max(200).optional(),
  terminal: z.string().max(200).optional(),
  voyageNo: z.string().max(120).optional(),
  grt: z.number().finite().optional(),
  nrt: z.number().finite().optional(),
  arrivalDate: z.string().max(40).optional(),
  berthingDate: z.string().max(40).optional(),
  departureDate: z.string().max(40).optional(),
  scheduledDates: z.string().max(120).optional(),
  sku: z.string().max(80).optional(),
  baseUnitPrice: z.number().finite().optional(),
  stockOnHand: z.string().max(120).optional(),
  defaultDeliverables: z.array(OperationalDeliverableDtoSchema),
});

export type OperationalFilePresetDto = z.infer<typeof OperationalFilePresetDtoSchema>;

export const InvoiceTemplateResourcesDtoSchema = z.object({
  catalog: z.array(PremadeDeliverableDtoSchema),
  operationalFiles: z.array(OperationalFilePresetDtoSchema),
});

export type InvoiceTemplateResourcesDto = z.infer<typeof InvoiceTemplateResourcesDtoSchema>;

export const OfficeInvoiceTemplateRouteParamsSchema = OfficeRouteParamsSchema.extend({
  templateId: UuidV7Schema,
}).strict();

export type OfficeInvoiceTemplateRouteParams = z.infer<
  typeof OfficeInvoiceTemplateRouteParamsSchema
>;

export const CreateInvoiceTemplateRequestSchema = z
  .object({
    name: z.string().trim().min(1, "Template name is required").max(120),
    type: z.string().trim().max(40).optional(),
    description: z.string().trim().max(400).optional(),
    code: z.string().trim().min(1).max(80).optional(),
    tag: z.string().trim().max(40).optional(),
    status: InvoiceTemplateStatusSchema.optional(),
    isDefault: z.boolean().optional(),
    currency: CurrencyCodeSchema.optional(),
    currencySymbol: z.string().trim().min(1).max(8).optional(),
    clientName: z.string().max(200).optional(),
    clientCode: z.string().max(80).optional(),
    billingTerms: z.string().max(120).optional(),
    sourceFileId: z.string().max(100).nullable().optional(),
    sourceFileType: z.string().max(60).nullable().optional(),
    headerFields: z.array(TemplateHeaderFieldDtoSchema).optional(),
    headerGrid: HeaderGridDtoSchema.optional(),
    globalConstants: z.record(z.string(), z.number().finite()).optional(),
    localConstants: z.record(z.string(), z.number().finite()).optional(),
    sections: z.array(TemplateSectionDtoSchema).optional(),
    grandTotal: TemplateGrandTotalDtoSchema.optional(),
  })
  .strict();

export type CreateInvoiceTemplateRequest = z.infer<typeof CreateInvoiceTemplateRequestSchema>;

export const UpdateInvoiceTemplateRequestSchema = z
  .object({
    name: z.string().trim().min(1, "Template name is required").max(120).optional(),
    type: z.string().trim().max(40).optional(),
    description: z.string().trim().max(400).optional(),
    code: z.string().trim().min(1).max(80).optional(),
    tag: z.string().trim().max(40).optional(),
    status: InvoiceTemplateStatusSchema.optional(),
    isDefault: z.boolean().optional(),
    currency: CurrencyCodeSchema.optional(),
    currencySymbol: z.string().trim().min(1).max(8).optional(),
    clientName: z.string().max(200).optional(),
    clientCode: z.string().max(80).optional(),
    billingTerms: z.string().max(120).optional(),
    sourceFileId: z.string().max(100).nullable().optional(),
    sourceFileType: z.string().max(60).nullable().optional(),
    headerFields: z.array(TemplateHeaderFieldDtoSchema).optional(),
    headerGrid: HeaderGridDtoSchema.optional(),
    globalConstants: z.record(z.string(), z.number().finite()).optional(),
    localConstants: z.record(z.string(), z.number().finite()).optional(),
    sections: z.array(TemplateSectionDtoSchema).optional(),
    grandTotal: TemplateGrandTotalDtoSchema.optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdateInvoiceTemplateRequest = z.infer<typeof UpdateInvoiceTemplateRequestSchema>;

export const ArchiveInvoiceTemplateRequestSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();

export type ArchiveInvoiceTemplateRequest = z.infer<typeof ArchiveInvoiceTemplateRequestSchema>;
