// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office Clients (soft-archive only, config-driven fields)
// and Office Staffs (wallet balance + config-driven fields). Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import {
  PaginationQuerySchema,
  UuidV7Schema,
  createPaginatedResponseSchema,
} from "../qrew1/common";
import { CurrencyCodeSchema } from "./currency";
import {
  IsoDateTimeSchema,
  OfficeConfiguredFieldsSchema,
  OfficeRecordLifecycleStatusSchema,
  OfficeRouteParamsSchema,
  SignedMinorAmountSchema,
  WalletStaffStatusSchema,
} from "./office-common";

// ---------------------------------------------------------------------------
// Office Clients (soft-archive only, never hard-deleted)
// ---------------------------------------------------------------------------

export const OfficeClientDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  /** Soft-archive status; archived clients reject writes with 409 OFFICE_RECORD_ARCHIVED. */
  lifecycleStatus: OfficeRecordLifecycleStatusSchema,
  /** Dynamic fields defined by the office's `customers` (Clients) page config. */
  fields: OfficeConfiguredFieldsSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  archivedAt: IsoDateTimeSchema.nullable(),
});

export type OfficeClientDto = z.infer<typeof OfficeClientDtoSchema>;

export const OfficeClientRouteParamsSchema = OfficeRouteParamsSchema.extend({
  clientId: UuidV7Schema,
}).strict();

export type OfficeClientRouteParams = z.infer<typeof OfficeClientRouteParamsSchema>;

export const ListOfficeClientsQuerySchema = PaginationQuerySchema.extend({
  lifecycleStatus: OfficeRecordLifecycleStatusSchema.optional(),
  search: z.string().trim().max(120).optional(),
}).strict();

export type ListOfficeClientsQuery = z.infer<typeof ListOfficeClientsQuerySchema>;

export const PaginatedOfficeClientsResponseSchema = createPaginatedResponseSchema(
  OfficeClientDtoSchema
);

export type PaginatedOfficeClientsResponse = z.infer<typeof PaginatedOfficeClientsResponseSchema>;

export const CreateOfficeClientRequestSchema = z
  .object({
    code: z.string().trim().min(1).max(64).optional(),
    name: z.string().trim().min(1).max(200),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict();

export type CreateOfficeClientRequest = z.infer<typeof CreateOfficeClientRequestSchema>;

/**
 * `PATCH /api/v1/offices/{officeId}/clients/{clientId}`.
 * Requires at least one field; archived clients reject writes with 409 `OFFICE_RECORD_ARCHIVED`.
 */
export const UpdateOfficeClientRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.name === undefined && body.fields === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one field to update",
      });
    }
  });

export type UpdateOfficeClientRequest = z.infer<typeof UpdateOfficeClientRequestSchema>;

/** `POST /api/v1/offices/{officeId}/clients/{clientId}/archive` (soft-archive / unarchive only). */
export const ArchiveOfficeClientRequestSchema = z
  .object({
    archived: z.boolean(),
  })
  .strict();

export type ArchiveOfficeClientRequest = z.infer<typeof ArchiveOfficeClientRequestSchema>;

// ---------------------------------------------------------------------------
// Office Staffs
// ---------------------------------------------------------------------------

export const OfficeStaffDtoSchema = z.object({
  id: UuidV7Schema,
  officeId: UuidV7Schema,
  userId: UuidV7Schema,
  staffCode: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email(),
  officeRole: z.string().trim().min(1).max(120),
  staffStatus: WalletStaffStatusSchema,
  currency: CurrencyCodeSchema,
  walletBalanceMinor: SignedMinorAmountSchema,
  /** Dynamic fields defined by the office's `staffs` page config. */
  fields: OfficeConfiguredFieldsSchema,
  joinedAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});

export type OfficeStaffDto = z.infer<typeof OfficeStaffDtoSchema>;

export const OfficeStaffRouteParamsSchema = OfficeRouteParamsSchema.extend({
  staffId: UuidV7Schema,
}).strict();

export type OfficeStaffRouteParams = z.infer<typeof OfficeStaffRouteParamsSchema>;

export const ListOfficeStaffsQuerySchema = PaginationQuerySchema.extend({
  staffStatus: WalletStaffStatusSchema.optional(),
  officeRole: z.string().trim().min(1).max(120).optional(),
  search: z.string().trim().max(120).optional(),
}).strict();

export type ListOfficeStaffsQuery = z.infer<typeof ListOfficeStaffsQuerySchema>;

export const PaginatedOfficeStaffsResponseSchema = createPaginatedResponseSchema(
  OfficeStaffDtoSchema
);

export type PaginatedOfficeStaffsResponse = z.infer<typeof PaginatedOfficeStaffsResponseSchema>;

export const UpdateOfficeStaffRequestSchema = z
  .object({
    officeRole: z.string().trim().min(1).max(120).optional(),
    staffStatus: WalletStaffStatusSchema.optional(),
    fields: OfficeConfiguredFieldsSchema.optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (
      body.officeRole === undefined &&
      body.staffStatus === undefined &&
      body.fields === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one field to update",
      });
    }
  });

export type UpdateOfficeStaffRequest = z.infer<typeof UpdateOfficeStaffRequestSchema>;
