import { describe, expect, it, vi, beforeEach } from "vitest";
import { CommerceOfficeSettingsDtoSchema } from "@/contracts";
import { ApiError } from "../errors";

const mockApiFetch = vi.fn();

vi.mock("../client", () => ({
  apiFetch: (...args: unknown[]) => mockApiFetch(...args),
}));

import { fetchCommerceOfficeSettings } from "../endpoints/office-settings";

describe("officeSettingsApi & fetchCommerceOfficeSettings", () => {
  beforeEach(() => {
    mockApiFetch.mockReset();
  });

  describe("happy paths", () => {
    it("reads Qrew commerce settings in http mode and mock settings otherwise", async () => {
      mockApiFetch.mockResolvedValueOnce({ currency: "BDT" });
      const httpRes = await fetchCommerceOfficeSettings("tenant-1", "office-1", undefined, "http");
      expect(httpRes).toEqual({ currency: "BDT" });
      expect(mockApiFetch).toHaveBeenCalledWith(
        "/tenants/tenant-1/offices/office-1/commerce/settings",
        expect.objectContaining({ schema: CommerceOfficeSettingsDtoSchema })
      );

      mockApiFetch.mockResolvedValueOnce({
        officeId: "0195a1b2-3c4d-7e8f-9a0b-000000000003",
        currency: "USD",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });
      const mockRes = await fetchCommerceOfficeSettings("tenant-1", "office-1", undefined, "mock");
      expect(mockRes.currency).toBe("USD");
      expect(mockApiFetch).toHaveBeenLastCalledWith(
        "/offices/office-1/settings",
        expect.any(Object)
      );
    });
  });

  describe("edge cases", () => {
    it("parses valid 3-letter ISO 4217 currency codes with CommerceOfficeSettingsDtoSchema", () => {
      expect(CommerceOfficeSettingsDtoSchema.parse({ currency: "BDT", minorUnits: 2 })).toEqual({
        currency: "BDT",
        minorUnits: 2,
      });
      expect(CommerceOfficeSettingsDtoSchema.parse({ currency: "USD", minorUnits: 2 })).toEqual({
        currency: "USD",
        minorUnits: 2,
      });
    });
  });

  describe("error cases", () => {
    it("rejects invalid currency codes and propagates 404 ApiError", async () => {
      expect(CommerceOfficeSettingsDtoSchema.safeParse({ currency: "bdt" }).success).toBe(false);
      expect(CommerceOfficeSettingsDtoSchema.safeParse({ currency: "US" }).success).toBe(false);

      mockApiFetch.mockRejectedValueOnce(
        new ApiError({ status: 404, code: "OFFICE_SETTINGS_NOT_FOUND", message: "Not found" })
      );
      await expect(
        fetchCommerceOfficeSettings("tenant-1", "office-1", undefined, "http")
      ).rejects.toMatchObject({ status: 404, code: "OFFICE_SETTINGS_NOT_FOUND" });
    });
  });
});
