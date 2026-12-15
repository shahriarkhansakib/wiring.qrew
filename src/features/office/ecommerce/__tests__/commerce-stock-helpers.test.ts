import { describe, expect, it } from "vitest";
import type { LowStockVariantDto, ProductDetailDto, ProductDto } from "@/contracts";
import {
  buildInventoryRows,
  buildLowStockRows,
  formatInsufficientStockError,
  formatMovementReason,
  formatStockDelta,
  formatVariantOptions,
  getStockActionAccess,
  isLowStockVariant,
} from "../commerce-stock-helpers";

const TENANT_ID = "019a0000-0000-7000-8000-000000000001";
const OFFICE_ID = "019a0000-0000-7000-8000-000000000002";
const PRODUCT_ID = "019a0000-0000-7000-8000-000000000010";
const VARIANT_ID_1 = "019a0000-0000-7000-8000-000000000020";
const VARIANT_ID_2 = "019a0000-0000-7000-8000-000000000021";
const NOW = "2026-03-01T10:00:00.000Z";

const PRODUCT_SUMMARY: ProductDto = {
  id: PRODUCT_ID,
  tenantId: TENANT_ID,
  officeId: OFFICE_ID,
  name: "Classic Tee",
  optionNames: ["Size", "Color"],
  imageKeys: [],
  images: [],
  fields: {},
  status: "active",
  archivedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
};

const PRODUCT_DETAIL: ProductDetailDto = {
  ...PRODUCT_SUMMARY,
  variants: [
    {
      id: VARIANT_ID_1,
      productId: PRODUCT_ID,
      sku: "TEE-S-BLK",
      options: { Size: "S", Color: "Black" },
      priceMinor: 2500,
      stockOnHand: 4,
      lowStockThreshold: 5,
      fields: {},
      status: "active",
      archivedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: VARIANT_ID_2,
      productId: PRODUCT_ID,
      sku: "TEE-ARCH",
      options: { Size: "M", Color: "Black" },
      priceMinor: 2500,
      stockOnHand: 0,
      lowStockThreshold: 5,
      fields: {},
      status: "archived",
      archivedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
};

describe("commerce-stock-helpers", () => {
  describe("happy paths", () => {
    it("builds active variant rows and low-stock rows with formatted options and deltas", () => {
      const detailMap = new Map([[PRODUCT_ID, PRODUCT_DETAIL]]);
      const rows = buildInventoryRows([PRODUCT_SUMMARY], detailMap);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.sku).toBe("TEE-S-BLK");
      expect(formatVariantOptions(rows[0]!.options)).toBe("Size: S · Color: Black");
      expect(isLowStockVariant(rows[0]!.stockOnHand, rows[0]!.lowStockThreshold)).toBe(true);

      const lowDto: LowStockVariantDto = {
        ...PRODUCT_DETAIL.variants[0]!,
        productName: "Classic Tee",
      };
      const lowRows = buildLowStockRows([lowDto], "tee-s");
      expect(lowRows).toHaveLength(1);
      expect(lowRows[0]!.productName).toBe("Classic Tee");

      expect(formatStockDelta(10)).toBe("+10");
      expect(formatStockDelta(-1)).toBe("-1");
      expect(formatMovementReason("order_cancel")).toBe("Order cancel");
    });

    it("grants adjust, receive, and history access when variant is active and permissions are present", () => {
      expect(
        getStockActionAccess({
          status: "active",
          canAdjustPerm: true,
          canReceivePerm: true,
          canReadMovementsPerm: true,
        })
      ).toEqual({
        canAdjust: true,
        canReceive: true,
        canReadMovements: true,
      });
    });
  });

  describe("edge cases", () => {
    it("treats empty options as Default and stock equal to threshold as low stock", () => {
      expect(formatVariantOptions({})).toBe("Default");
      expect(isLowStockVariant(5, 5)).toBe(true);
      expect(isLowStockVariant(6, 5)).toBe(false);
    });

    it("hides adjust and receive on archived variants while keeping movement history readable", () => {
      expect(
        getStockActionAccess({
          status: "archived",
          canAdjustPerm: true,
          canReceivePerm: true,
          canReadMovementsPerm: true,
        })
      ).toEqual({
        canAdjust: false,
        canReceive: false,
        canReadMovements: true,
      });
    });
  });

  describe("error cases", () => {
    it("formats 409 INSUFFICIENT_STOCK messages with or without refreshed stock", () => {
      expect(formatInsufficientStockError(3)).toBe("Insufficient stock: current on-hand stock is 3.");
      expect(formatInsufficientStockError(null)).toBe(
        "Not enough stock for this change. Refreshing current stock."
      );
    });

    it("blocks adjust/receive/movements when permissions are missing", () => {
      expect(
        getStockActionAccess({
          status: "active",
          canAdjustPerm: false,
          canReceivePerm: false,
          canReadMovementsPerm: false,
        })
      ).toEqual({
        canAdjust: false,
        canReceive: false,
        canReadMovements: false,
      });
    });
  });
});
