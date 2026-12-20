// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Office Admin Delivery & Payment Settings contracts.
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import { CurrencyCodeSchema, MAX_MINOR_AMOUNT } from "./currency";
import { IsoDateTimeSchema } from "./office-common";

export const DeliveryFeeRuleTypeSchema = z.enum(["flat", "free_above", "disabled"]);
export type DeliveryFeeRuleType = z.infer<typeof DeliveryFeeRuleTypeSchema>;

export const DeliveryChannelRuleSchema = z
  .object({
    enabled: z.boolean(),
    feeType: DeliveryFeeRuleTypeSchema,
    flatFeeMinor: z.number().int().min(0).max(MAX_MINOR_AMOUNT),
    freeAboveMinor: z.number().int().min(0).max(MAX_MINOR_AMOUNT).nullable(),
  })
  .strict()
  .superRefine((rule, ctx) => {
    if (rule.enabled && rule.feeType === "free_above" && rule.freeAboveMinor === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["freeAboveMinor"],
        message: "Free-delivery threshold is required when fee type is free_above.",
      });
    }
  });

export type DeliveryChannelRule = z.infer<typeof DeliveryChannelRuleSchema>;

/** `GET /api/v1/offices/{officeId}/delivery-settings` */
export const OfficeDeliverySettingsDtoSchema = z.object({
  officeId: UuidV7Schema,
  currency: CurrencyCodeSchema,
  webOrders: DeliveryChannelRuleSchema,
  staffOrders: DeliveryChannelRuleSchema,
  updatedAt: IsoDateTimeSchema,
});

export type OfficeDeliverySettingsDto = z.infer<typeof OfficeDeliverySettingsDtoSchema>;

/** `PATCH /api/v1/offices/{officeId}/delivery-settings` */
export const UpdateOfficeDeliverySettingsRequestSchema = z
  .object({
    webOrders: DeliveryChannelRuleSchema,
    staffOrders: DeliveryChannelRuleSchema,
  })
  .strict();

export type UpdateOfficeDeliverySettingsRequest = z.infer<
  typeof UpdateOfficeDeliverySettingsRequestSchema
>;

/** `GET /api/v1/offices/{officeId}/payment-settings` */
export const OfficePaymentSettingsDtoSchema = z.object({
  officeId: UuidV7Schema,
  cashOnDeliveryEnabled: z.boolean(),
  cashOnDeliveryInstructions: z.string().trim().max(500),
  onlinePaymentsEnabled: z.boolean(),
  updatedAt: IsoDateTimeSchema,
});

export type OfficePaymentSettingsDto = z.infer<typeof OfficePaymentSettingsDtoSchema>;

/** `PATCH /api/v1/offices/{officeId}/payment-settings` */
export const UpdateOfficePaymentSettingsRequestSchema = z
  .object({
    cashOnDeliveryEnabled: z.boolean(),
    cashOnDeliveryInstructions: z.string().trim().max(500).optional(),
  })
  .strict();

export type UpdateOfficePaymentSettingsRequest = z.infer<
  typeof UpdateOfficePaymentSettingsRequestSchema
>;
