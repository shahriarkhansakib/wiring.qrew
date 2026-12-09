// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office configured page fields contract (Issue #65).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { OfficeConfiguredFieldTypeSchema } from "./office-common";

export const OfficePageFieldConfigDtoSchema = z.object({
  key: z.string().trim().min(1).max(64),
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
  mode: z.enum(["ecommerce", "standard"]).optional(),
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
  "files",
  "customers",
  "staffs",
  "products",
  "suppliers",
  "orders",
]);

export type OfficeConfigurablePageId = z.infer<typeof OfficeConfigurablePageIdSchema>;

/** `POST /api/v1/offices/{officeId}/config/clear-renamed-fields` */
export const ClearRenamedOfficeFieldsRequestSchema = z
  .object({
    pageId: OfficeConfigurablePageIdSchema,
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
