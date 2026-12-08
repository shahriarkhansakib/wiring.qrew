// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office Settings contract (one ISO 4217 currency per office).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { CurrencyCodeSchema } from "./currency";
import { IsoDateTimeSchema } from "./office-common";

/**
 * `GET /api/v1/offices/{officeId}/settings` and `PATCH /api/v1/offices/{officeId}/settings`.
 * Prototype behaviour: a new office's settings row starts with `DEFAULT_PLAN_CURRENCY`
 * until an admin changes it; the backend decides the real default at office creation.
 */
export const OfficeSettingsDtoSchema = z.object({
  officeId: UuidV7Schema,
  currency: CurrencyCodeSchema,
  updatedAt: IsoDateTimeSchema,
});

export type OfficeSettingsDto = z.infer<typeof OfficeSettingsDtoSchema>;

/**
 * `PATCH /api/v1/offices/{officeId}/settings`.
 * Currency can only change while the office has no money records (wallet balance, requisition,
 * expense, or ledger transaction); otherwise a different currency answers 409 `OFFICE_CURRENCY_LOCKED`.
 * Sending the same currency value is a no-op 200.
 */
export const UpdateOfficeSettingsRequestSchema = z
  .object({
    currency: CurrencyCodeSchema,
  })
  .strict();

export type UpdateOfficeSettingsRequest = z.infer<typeof UpdateOfficeSettingsRequestSchema>;
