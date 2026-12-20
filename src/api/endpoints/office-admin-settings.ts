import {
  OfficeDeliverySettingsDtoSchema,
  OfficePaymentSettingsDtoSchema,
  type OfficeDeliverySettingsDto,
  type OfficePaymentSettingsDto,
  type UpdateOfficeDeliverySettingsRequest,
  type UpdateOfficePaymentSettingsRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function deliveryPath(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/delivery-settings`;
}

function paymentPath(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}/payment-settings`;
}

/** Proposed Office Admin Delivery & Payment Settings API endpoints. */
export const officeAdminSettingsApi = {
  getDelivery(officeId: string, signal?: AbortSignal): Promise<OfficeDeliverySettingsDto> {
    return apiFetch(deliveryPath(officeId), {
      schema: OfficeDeliverySettingsDtoSchema,
      signal,
    });
  },

  updateDelivery(
    officeId: string,
    body: UpdateOfficeDeliverySettingsRequest
  ): Promise<OfficeDeliverySettingsDto> {
    return apiFetch(deliveryPath(officeId), {
      method: "PATCH",
      body,
      schema: OfficeDeliverySettingsDtoSchema,
    });
  },

  getPayment(officeId: string, signal?: AbortSignal): Promise<OfficePaymentSettingsDto> {
    return apiFetch(paymentPath(officeId), {
      schema: OfficePaymentSettingsDtoSchema,
      signal,
    });
  },

  updatePayment(
    officeId: string,
    body: UpdateOfficePaymentSettingsRequest
  ): Promise<OfficePaymentSettingsDto> {
    return apiFetch(paymentPath(officeId), {
      method: "PATCH",
      body,
      schema: OfficePaymentSettingsDtoSchema,
    });
  },
};
