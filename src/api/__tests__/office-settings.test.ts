import { describe, expect, it, vi, beforeEach } from "vitest";
import { CommerceOfficeSettingsDtoSchema } from "@/contracts";
import { ApiError } from "../errors";

const mockApiFetch = vi.fn();

vi.mock("../client", () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

import { fetchCommerceOfficeSettings, officeSettingsApi } from "../endpoints/office-settings";

describe("officeSettingsApi & fetchCommerceOfficeSettings", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
  });

  describe("happy paths", () => {
    it("reads Qrew commerce settings and platform currency endpoints", async () => {
      mockApiFetch.mockResolvedValueOnce({ currency: "BDT", minorUnits: 2 });
      const res = await fetchCommerceOfficeSettings("tenant-1", "office-1");
      expect(res).toEqual({ currency: "BDT", minorUnits: 2 });
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/tenants/tenant-1/offices/office-1/commerce/settings",
        expect.objectContaining({ schema: CommerceOfficeSettingsDtoSchema })
      );

      mockApiFetch.mockResolvedValueOnce({ currency: "USD", minorUnits: 2 });
      const platformRes = await officeSettingsApi.updatePlatformCurrency("tenant-1", "office-1", {
        currency: "USD",
      });
      expect(platformRes).toEqual({ currency: "USD", minorUnits: 2 });
      expect(mockApiFetch).toHaveBeenLastCalledWith(
        "/platform/tenants/tenant-1/offices/office-1/currency",
        expect.objectContaining({
          method: "PUT",
          body: { currency: "USD" },
          schema: CommerceOfficeSettingsDtoSchema,
        })
      );
    });
  });

  describe("edge cases", () => {
    it("parses valid 3-letter ISO 4217 currency codes with CommerceOfficeSettingsDtoSchema", () => {
      expect(CommerceOfficeSettingsDtoSchema.parse({ currency: "BDT", minorUnits: 2 })).toEqual({
        currency: "BDT",
        minorUnits: 2,
      });
      expect(CommerceOfficeSettingsDtoSchema.parse({ currency: "JPY", minorUnits: 0 })).toEqual({
        currency: "JPY",
        minorUnits: 0,
      });
      expect(CommerceOfficeSettingsDtoSchema.parse({ currency: "USD", minorUnits: 2 })).toEqual({
        currency: "USD",
        minorUnits: 2,
      });
    });
  });

  describe("error cases", () => {
    it("rejects invalid currency codes and propagates 404 ApiError", async () => {
      expect(CommerceOfficeSettingsDtoSchema.safeParse({ currency: "bdt", minorUnits: 2 }).success).toBe(
        false
      );
      expect(CommerceOfficeSettingsDtoSchema.safeParse({ currency: "US", minorUnits: 2 }).success).toBe(
        false
      );

      mockApiFetch.mockRejectedValueOnce(
        new ApiError({ status: 404, code: "OFFICE_SETTINGS_NOT_FOUND", message: "Not found" })
      );
      await expect(fetchCommerceOfficeSettings("tenant-1", "office-1")).rejects.toMatchObject({
        status: 404,
        code: "OFFICE_SETTINGS_NOT_FOUND",
      });
    });
  });
});
