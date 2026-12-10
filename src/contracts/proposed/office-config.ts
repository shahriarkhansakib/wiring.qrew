// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office configured page fields & configuration center contract (Issues #65, #75).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import {
  IsoDateTimeSchema,
  OfficeConfiguredFieldKeySchema,
  OfficeConfiguredFieldTypeSchema,
} from "./office-common";

export const OfficeOperatingModeSchema = z.enum(["ecommerce", "standard"]);

export type OfficeOperatingModeDto = z.infer<typeof OfficeOperatingModeSchema>;

export const OfficePageFieldConfigDtoSchema = z.object({
  key: OfficeConfiguredFieldKeySchema,
  label: z.string().trim().min(1).max(120),
  type: OfficeConfiguredFieldTypeSchema,
  required: z.boolean(),
  options: z.array(z.string()).optional(),
  placeholder: z.string().optional(),
  showInTable: z.boolean(),
  showInForm: z.boolean(),
  showInDetails: z.boolean(),
  isSystem: z.boolean().optional(),
});

export type OfficePageFieldConfigDto = z.infer<typeof OfficePageFieldConfigDtoSchema>;

/**
 * `GET /api/v1/offices/{officeId}/config`.
 * Returns the **published** configuration of the office (from the Configuration Center's
 * draft -> preview -> publish lifecycle), never an unpublished draft.
 */
export const OfficeConfiguredPagesDtoSchema = z.object({
  officeId: UuidV7Schema,
  mode: OfficeOperatingModeSchema.optional(),
  pages: z.object({
    files: z.array(OfficePageFieldConfigDtoSchema),
    customers: z.array(OfficePageFieldConfigDtoSchema),
    staffs: z.array(OfficePageFieldConfigDtoSchema),
    products: z.array(OfficePageFieldConfigDtoSchema),
    suppliers: z.array(OfficePageFieldConfigDtoSchema),
    orders: z.array(OfficePageFieldConfigDtoSchema),
  }),
});

export type OfficeConfiguredPagesDto = z.infer<typeof OfficeConfiguredPagesDtoSchema>;

export const OfficeConfigurablePageIdSchema = z.enum([
  "dashboard",
  "customers",
  "products",
  "inventory",
  "suppliers",
  "orders",
  "staffs",
  "files",
  "financials",
]);

export type OfficeConfigurablePageId = z.infer<typeof OfficeConfigurablePageIdSchema>;

export const OfficeClearableFieldPageIdSchema = z.enum([
  "files",
  "customers",
  "staffs",
  "products",
  "suppliers",
  "orders",
]);

export type OfficeClearableFieldPageId = z.infer<typeof OfficeClearableFieldPageIdSchema>;

/** `POST /api/v1/offices/{officeId}/config/clear-renamed-fields` */
export const ClearRenamedOfficeFieldsRequestSchema = z
  .object({
    pageId: OfficeClearableFieldPageIdSchema,
    fieldKeys: z.array(z.string().trim().min(1).max(64)).min(1),
  })
  .strict();

export type ClearRenamedOfficeFieldsRequest = z.infer<typeof ClearRenamedOfficeFieldsRequestSchema>;

export const ClearRenamedOfficeFieldsResponseSchema = z.object({
  clearedCount: z.number().int().min(0),
});

export type ClearRenamedOfficeFieldsResponse = z.infer<
  typeof ClearRenamedOfficeFieldsResponseSchema
>;

export const OfficeWidgetConfigDtoSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  description: z.string().max(240).optional(),
  enabled: z.boolean(),
});

export type OfficeWidgetConfigDto = z.infer<typeof OfficeWidgetConfigDtoSchema>;

export const OfficePageConfigDtoSchema = z.object({
  id: OfficeConfigurablePageIdSchema,
  enabled: z.boolean(),
  sidebarLabel: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(300),
  singularName: z.string().trim().min(1).max(80),
  pluralName: z.string().trim().min(1).max(80),
  defaultLayout: z.enum(["list", "grid"]).optional(),
  pageSize: z.number().int().min(2).max(100).optional(),
  defaultRangeDays: z.union([z.literal(7), z.literal(30), z.literal(90)]).optional(),
  widgets: z.array(OfficeWidgetConfigDtoSchema),
  fields: z.array(OfficePageFieldConfigDtoSchema),
  actions: z.record(z.string(), z.boolean()),
  lists: z.record(z.string(), z.array(z.string().trim().min(1).max(120)).min(1)),
});

export type OfficePageConfigDto = z.infer<typeof OfficePageConfigDtoSchema>;

export const OfficeWorkspaceConfigDtoSchema = z.object({
  mode: OfficeOperatingModeSchema,
  currencyCode: z.string().trim().min(1).max(8),
  currencySymbol: z.string().trim().min(1).max(6),
  pages: z.object({
    dashboard: OfficePageConfigDtoSchema,
    customers: OfficePageConfigDtoSchema,
    products: OfficePageConfigDtoSchema,
    inventory: OfficePageConfigDtoSchema,
    suppliers: OfficePageConfigDtoSchema,
    orders: OfficePageConfigDtoSchema,
    staffs: OfficePageConfigDtoSchema,
    files: OfficePageConfigDtoSchema,
    financials: OfficePageConfigDtoSchema,
  }),
});

export type OfficeWorkspaceConfigDto = z.infer<typeof OfficeWorkspaceConfigDtoSchema>;

export const OfficeFacilityConfigDtoSchema = z.object({
  code: z.string().trim().min(1).max(40),
  tier: z.string().trim().min(1).max(80),
  operatingHours: z.string().trim().min(1).max(120),
  primaryContact: z.string().trim().min(1).max(80),
});

export type OfficeFacilityConfigDto = z.infer<typeof OfficeFacilityConfigDtoSchema>;

export const OfficeFacilityPatchSchema = OfficeFacilityConfigDtoSchema.partial().strict();

export type OfficeFacilityPatch = z.infer<typeof OfficeFacilityPatchSchema>;

export const OfficeConfigWorkspaceDtoSchema = z.object({
  office: z.object({
    id: UuidV7Schema,
    name: z.string(),
    slug: z.string(),
    status: z.string(),
  }),
  tenant: z.object({
    id: UuidV7Schema,
    name: z.string(),
    slug: z.string(),
  }),
  facility: OfficeFacilityConfigDtoSchema,
  facilityDraft: OfficeFacilityConfigDtoSchema.nullable(),
  published: OfficeWorkspaceConfigDtoSchema,
  draft: OfficeWorkspaceConfigDtoSchema.nullable(),
  status: z.enum(["published", "draft"]),
  version: z.number().int().min(1),
  updatedAt: IsoDateTimeSchema,
  publishedAt: IsoDateTimeSchema.nullable(),
});

export type OfficeConfigWorkspaceDto = z.infer<typeof OfficeConfigWorkspaceDtoSchema>;

export const OfficeRenamedFieldSummarySchema = z.object({
  key: z.string(),
  oldLabel: z.string(),
  newLabel: z.string(),
});

export type OfficeRenamedFieldSummary = z.infer<typeof OfficeRenamedFieldSummarySchema>;

export const OfficeConfigPreviewDtoSchema = z.object({
  officeId: UuidV7Schema,
  hasDraft: z.boolean(),
  version: z.number().int().min(1),
  effective: OfficeWorkspaceConfigDtoSchema,
  effectiveFacility: OfficeFacilityConfigDtoSchema,
  changedPages: z.array(OfficeConfigurablePageIdSchema),
  renamedFieldsByPage: z.partialRecord(
    OfficeConfigurablePageIdSchema,
    z.array(OfficeRenamedFieldSummarySchema)
  ),
});

export type OfficeConfigPreviewDto = z.infer<typeof OfficeConfigPreviewDtoSchema>;

/** `PUT /api/v1/offices/{officeId}/config/draft` */
export const SaveOfficeConfigDraftRequestSchema = z
  .object({
    mode: OfficeOperatingModeSchema.optional(),
    currencyCode: z.string().trim().min(1).max(8).optional(),
    currencySymbol: z.string().trim().min(1).max(6).optional(),
    facility: OfficeFacilityPatchSchema.optional(),
    pageVisibility: z.partialRecord(OfficeConfigurablePageIdSchema, z.boolean()).optional(),
    pageId: OfficeConfigurablePageIdSchema.optional(),
    page: OfficePageConfigDtoSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
  })
  .strict();

export type SaveOfficeConfigDraftRequest = z.infer<typeof SaveOfficeConfigDraftRequestSchema>;

/** `POST /api/v1/offices/{officeId}/config/publish` */
export const PublishOfficeConfigRequestSchema = z
  .object({
    mode: OfficeOperatingModeSchema.optional(),
    currencyCode: z.string().trim().min(1).max(8).optional(),
    currencySymbol: z.string().trim().min(1).max(6).optional(),
    facility: OfficeFacilityPatchSchema.optional(),
    pageVisibility: z.partialRecord(OfficeConfigurablePageIdSchema, z.boolean()).optional(),
    pageId: OfficeConfigurablePageIdSchema.optional(),
    page: OfficePageConfigDtoSchema.optional(),
    confirmClearRenamedFields: z.boolean().optional(),
    expectedVersion: z.number().int().min(1).optional(),
  })
  .strict();

export type PublishOfficeConfigRequest = z.infer<typeof PublishOfficeConfigRequestSchema>;

export const PublishOfficeConfigResponseSchema = z.object({
  workspace: OfficeConfigWorkspaceDtoSchema,
  clearedFieldsCount: z.number().int().min(0),
});

export type PublishOfficeConfigResponse = z.infer<typeof PublishOfficeConfigResponseSchema>;

/** `POST /api/v1/offices/{officeId}/config/reset` */
export const ResetOfficeConfigRequestSchema = z
  .object({
    scope: z.enum(["all", "page", "draft"]),
    pageId: OfficeConfigurablePageIdSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
  })
  .strict();

export type ResetOfficeConfigRequest = z.infer<typeof ResetOfficeConfigRequestSchema>;
