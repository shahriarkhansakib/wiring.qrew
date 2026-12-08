// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office Files & QrewFlow workflow stage contracts.
// Currency comes from GET /api/v1/offices/{officeId}/settings and is stamped by the server
// on every new file (never sent by clients). Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import {
  PaginationQuerySchema,
  UuidV7Schema,
  createPaginatedResponseSchema,
} from "../qrew1/common";
import { CurrencyCodeSchema, MinorAmountSchema } from "./currency";
import {
  IsoDateTimeSchema,
  OfficeConfiguredFieldsSchema,
  OfficeRecordLifecycleStatusSchema,
  OfficeRouteParamsSchema,
} from "./office-common";

export const OfficeFileAttachmentSchema = z.object({
  id: UuidV7Schema,
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.int().min(0),
  uploadedAt: IsoDateTimeSchema,
});

export type OfficeFileAttachmentDto = z.infer<typeof OfficeFileAttachmentSchema>;

export const OfficeFileInvoiceSummarySchema = z.object({
  id: UuidV7Schema,
  invoiceNo: z.string().trim().min(1).max(64),
  status: z.enum(["draft", "issued", "paid", "void"]),
  totalMinor: MinorAmountSchema,
  currency: CurrencyCodeSchema,
  issuedAt: IsoDateTimeSchema.nullable(),
});

export type OfficeFileInvoiceSummaryDto = z.infer<typeof OfficeFileInvoiceSummarySchema>;

export const OfficeFileDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  fileCode: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  clientId: UuidV7Schema.nullable(),
  clientName: z.string().trim().min(1).max(200).nullable(),
  /**
   * QrewFlow workflow tracking fields.
   * Each office is seeded with a default published `Created -> Completed` workflow in QrewFlow;
   * existing files stay pinned to the `workflowVersionId` they started on even if a newer version is published.
   */
  workflowId: UuidV7Schema.nullable(),
  workflowVersionId: UuidV7Schema.nullable(),
  stageKey: z.string().trim().min(1).max(64),
  stageLabel: z.string().trim().min(1).max(120),
  isTerminalStage: z.boolean(),
  stageEnteredAt: IsoDateTimeSchema,
  /** Soft-archive lifecycle status; archived files are read-only (409 OFFICE_RECORD_ARCHIVED). */
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  /** Office ISO 4217 currency stamped from office settings, and aggregated expense balance in integer minor units. */
  currency: CurrencyCodeSchema,
  totalExpensesMinor: MinorAmountSchema,
  /** Dynamic fields defined by the office's `files` page config. */
  fields: OfficeConfiguredFieldsSchema,
  attachments: z.array(OfficeFileAttachmentSchema),
  invoices: z.array(OfficeFileInvoiceSummarySchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable(),
});

export type OfficeFileDto = z.infer<typeof OfficeFileDtoSchema>;

export const OfficeFileRouteParamsSchema = OfficeRouteParamsSchema.extend({
  fileId: UuidV7Schema,
}).strict();

export type OfficeFileRouteParams = z.infer<typeof OfficeFileRouteParamsSchema>;

export const ListOfficeFilesQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  stageKey: z.string().trim().min(1).max(64).optional(),
  clientId: UuidV7Schema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();

export type ListOfficeFilesQuery = z.infer<typeof ListOfficeFilesQuerySchema>;

export const PaginatedOfficeFilesResponseSchema = createPaginatedResponseSchema(OfficeFileDtoSchema);

export type PaginatedOfficeFilesResponse = z.infer<typeof PaginatedOfficeFilesResponseSchema>;

/**
 * `POST /api/v1/offices/{officeId}/files`.
 * Omits `currency`: the server stamps the office currency from office settings (`.strict()` rejects client-supplied `currency` with 422).
 */
export const CreateOfficeFileRequestSchema = z
  .object({
    fileCode: z.string().trim().min(1).max(64),
    title: z.string().trim().min(1).max(200),
    clientId: UuidV7Schema.nullable().optional(),
    workflowId: UuidV7Schema.nullable().optional(),
    workflowVersionId: UuidV7Schema.nullable().optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();

export type CreateOfficeFileRequest = z.infer<typeof CreateOfficeFileRequestSchema>;

/**
 * `PATCH /api/v1/offices/{officeId}/files/{fileId}`.
 * Requires at least one field; archived files reject updates with 409 `OFFICE_RECORD_ARCHIVED`.
 */
export const UpdateOfficeFileRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    clientId: UuidV7Schema.nullable().optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.title === undefined && body.clientId === undefined && body.fields === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one field to update",
      });
    }
  });

export type UpdateOfficeFileRequest = z.infer<typeof UpdateOfficeFileRequestSchema>;

/**
 * `POST /api/v1/offices/{officeId}/files/{fileId}/stage`.
 * Advances a file along its pinned QrewFlow `workflowVersionId`:
 * - `422 VALIDATION_ERROR` if `targetStageKey` does not exist in `workflowVersionId`.
 * - `409 OFFICE_FILE_STAGE_INVALID` if `targetStageKey` exists in `workflowVersionId` but is not
 *   reachable via a directed edge from the current `stageKey`.
 * - `409 OFFICE_RECORD_ARCHIVED` if the file is archived.
 */
export const AdvanceOfficeFileStageRequestSchema = z
  .object({
    targetStageKey: z.string().trim().min(1).max(64),
  })
  .strict();

export type AdvanceOfficeFileStageRequest = z.infer<typeof AdvanceOfficeFileStageRequestSchema>;

/** `POST /api/v1/offices/{officeId}/files/{fileId}/archive` */
export const ArchiveOfficeFileRequestSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();

export type ArchiveOfficeFileRequest = z.infer<typeof ArchiveOfficeFileRequestSchema>;
