import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  OfficeDeliverySettingsDtoSchema,
  OfficePaymentSettingsDtoSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstOfficeId(): string {
  const store = getStore();
  const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Admin Delivery & Payment Settings MSW contract", () => {
  describe("happy paths", () => {
    it("reads and updates delivery settings for web and staff orders", async () => {
      const officeId = firstOfficeId();
      const initial = OfficeDeliverySettingsDtoSchema.parse(
        await api.office.adminSettings.getDelivery(officeId)
      );
      expect(initial.officeId).toBe(officeId);
      expect(initial.webOrders.enabled).toBe(true);

      const updated = OfficeDeliverySettingsDtoSchema.parse(
        await api.office.adminSettings.updateDelivery(officeId, {
          webOrders: {
            enabled: true,
            feeType: "free_above",
            flatFeeMinor: 8000,
            freeAboveMinor: 150000,
          },
          staffOrders: {
            enabled: true,
            feeType: "flat",
            flatFeeMinor: 5000,
            freeAboveMinor: null,
          },
        })
      );

      expect(updated.webOrders.feeType).toBe("free_above");
      expect(updated.webOrders.freeAboveMinor).toBe(150000);
      expect(updated.staffOrders.enabled).toBe(true);
      expect(updated.staffOrders.flatFeeMinor).toBe(5000);
    });

    it("reads and updates cash-on-delivery payment settings while keeping online payments disabled", async () => {
      const officeId = firstOfficeId();
      const initial = OfficePaymentSettingsDtoSchema.parse(
        await api.office.adminSettings.getPayment(officeId)
      );
      expect(initial.cashOnDeliveryEnabled).toBe(true);
      expect(initial.onlinePaymentsEnabled).toBe(false);

      const updated = OfficePaymentSettingsDtoSchema.parse(
        await api.office.adminSettings.updatePayment(officeId, {
          cashOnDeliveryEnabled: false,
          cashOnDeliveryInstructions: "COD temporarily paused.",
        })
      );

      expect(updated.cashOnDeliveryEnabled).toBe(false);
      expect(updated.cashOnDeliveryInstructions).toBe("COD temporarily paused.");
      expect(updated.onlinePaymentsEnabled).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("allows zero flat fee when delivery fee rule is flat", async () => {
      const officeId = firstOfficeId();
      const updated = OfficeDeliverySettingsDtoSchema.parse(
        await api.office.adminSettings.updateDelivery(officeId, {
          webOrders: {
            enabled: true,
            feeType: "flat",
            flatFeeMinor: 0,
            freeAboveMinor: null,
          },
          staffOrders: {
            enabled: false,
            feeType: "disabled",
            flatFeeMinor: 0,
            freeAboveMinor: null,
          },
        })
      );
      expect(updated.webOrders.flatFeeMinor).toBe(0);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR when free_above lacks a threshold", async () => {
      const officeId = firstOfficeId();
      const res = await rawRequest(`/offices/${officeId}/delivery-settings`, {
        method: "PATCH",
        body: {
          webOrders: {
            enabled: true,
            feeType: "free_above",
            flatFeeMinor: 5000,
            freeAboveMinor: null,
          },
          staffOrders: {
            enabled: false,
            feeType: "disabled",
            flatFeeMinor: 0,
            freeAboveMinor: null,
          },
        },
      });
      expect(res.status).toBe(422);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 404 for unknown officeId", async () => {
      const res = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/payment-settings`);
      expect(res.status).toBe(404);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe("OFFICE_NOT_FOUND");
    });
  });
});
