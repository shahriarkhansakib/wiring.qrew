// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Per-office Labels & Terms overrides contract.
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { IsoDateTimeSchema } from "./office-common";

export const TermOverridesSchema = z
  .object({
    tenant: z.string().trim().max(40).optional(),
    tenants: z.string().trim().max(40).optional(),
    office: z.string().trim().max(40).optional(),
    offices: z.string().trim().max(40).optional(),
    member: z.string().trim().max(40).optional(),
    members: z.string().trim().max(40).optional(),
  })
  .strict();

export type TermOverridesDto = z.infer<typeof TermOverridesSchema>;

/** `GET /api/v1/offices/{officeId}/terms` */
export const OfficeTermsDtoSchema = z.object({
  officeId: UuidV7Schema,
  tenantId: UuidV7Schema,
  overrides: TermOverridesSchema,
  updatedAt: IsoDateTimeSchema,
});

export type OfficeTermsDto = z.infer<typeof OfficeTermsDtoSchema>;

/** `PATCH /api/v1/offices/{officeId}/terms` */
export const UpdateOfficeTermsRequestSchema = z
  .object({
    overrides: TermOverridesSchema,
  })
  .strict();

export type UpdateOfficeTermsRequest = z.infer<typeof UpdateOfficeTermsRequestSchema>;
