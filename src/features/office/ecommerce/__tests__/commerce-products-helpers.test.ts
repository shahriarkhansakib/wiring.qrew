import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { AccessSnapshotDto, ProductDetailDto } from "@/contracts";
import { can } from "@/lib/access";
import {
  generateVariantRows,
  parseLowStockInput,
  mapCommerceApiErrors,
  summarizeProductDetail,
} from "../commerce-products-helpers";

describe("Commerce products helpers", () => {
  describe("happy paths", () => {
    it("generates 2 options x 3 values (6 combinations) in one step", () => {
      const result = generateVariantRows("Polo Shirt", [
        { id: "1", name: "Size", valuesText: "S, M" },
        { id: "2", name: "Color", valuesText: "Black, White, Navy" },
      ]);

      expect(result.optionNames).toEqual(["Size", "Color"]);
      expect(result.rows).toHaveLength(6);
      expect(result.rows[0]?.options).toEqual({ Size: "S", Color: "Black" });
      expect(result.rows[5]?.options).toEqual({ Size: "M", Color: "Navy" });
    });

    it("computes variant count, price range, and total stock summary", () => {
      const detail: ProductDetailDto = {
        id: "0195a1b2-3c4d-7e8f-9a0b-000000000001",
        tenantId: "0195a1b2-3c4d-7e8f-9a0b-000000000002",
        officeId: "0195a1b2-3c4d-7e8f-9a0b-000000000003",
        name: "Tee",
        optionNames: ["Size"],
        imageKeys: [],
        images: [],
        fields: {},
        status: "active",
        archivedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        variants: [
          {
            id: "0195a1b2-3c4d-7e8f-9a0b-000000000011",
            productId: "0195a1b2-3c4d-7e8f-9a0b-000000000001",
            sku: "TEE-S",
            options: { Size: "S" },
            priceMinor: 2000,
            stockOnHand: 15,
            lowStockThreshold: 5,
            fields: {},
            status: "active",
            archivedAt: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
          {
            id: "0195a1b2-3c4d-7e8f-9a0b-000000000012",
            productId: "0195a1b2-3c4d-7e8f-9a0b-000000000001",
            sku: "TEE-L",
            options: { Size: "L" },
            priceMinor: 2500,
            stockOnHand: 3,
            lowStockThreshold: 5,
            fields: {},
            status: "active",
            archivedAt: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      };

      const summary = summarizeProductDetail(detail, "USD");
      expect(summary?.variantCount).toBe(2);
      expect(summary?.totalStock).toBe(18);
      expect(summary?.hasLowStock).toBe(true);
      expect(summary?.priceRangeLabel).toBe("$20 – $25");
    });
  });

  describe("edge cases", () => {
    it("produces a single default variant when no options are configured and regenerates unedited SKUs", () => {
      const initial = generateVariantRows("", []);
      expect(initial.optionNames).toEqual([]);
      expect(initial.rows).toHaveLength(1);
      expect(initial.rows[0]?.sku).toBe("PROD-01");

      const named = generateVariantRows("Test T-Shirt", [], initial.rows);
      expect(named.rows[0]?.sku).toBe("TEST-T-SHIRT-01");
      expect(named.rows[0]?.options).toEqual({});

      const withOptions = generateVariantRows(
        "Test T-Shirt",
        [
          { id: "1", name: "Size", valuesText: "S, M" },
          { id: "2", name: "Color", valuesText: "Black" },
        ],
        named.rows
      );
      expect(withOptions.rows.map((r) => r.sku)).toEqual([
        "TEST-T-SHIRT-S-BLACK",
        "TEST-T-SHIRT-M-BLACK",
      ]);
    });

    it("preserves user-edited SKUs across product name and option changes", () => {
      const initial = generateVariantRows("Test T-Shirt", [
        { id: "1", name: "Size", valuesText: "S, M" },
      ]);
      const editedRows = initial.rows.map((row, idx) =>
        idx === 0 ? { ...row, sku: "CUSTOM-S-99", skuEdited: true } : row
      );
      const renamed = generateVariantRows(
        "Updated Hoodie",
        [{ id: "1", name: "Size", valuesText: "S, M" }],
        editedRows
      );
      expect(renamed.rows.map((r) => r.sku)).toEqual(["CUSTOM-S-99", "UPDATED-HOODIE-M"]);
    });

    it("summarizes product prices with currency when available or neutrally when null", async () => {
      const { summarizeProductDetail } = await import("../commerce-products-helpers");
      const detail = {
        id: "0195a1b2-3c4d-7e8f-9a0b-000000000010",
        tenantId: "0195a1b2-3c4d-7e8f-9a0b-000000000002",
        officeId: "0195a1b2-3c4d-7e8f-9a0b-000000000003",
        name: "Shirt",
        status: "active" as const,
        optionNames: [],
        imageKeys: [],
        images: [],
        fields: {},
        archivedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        variants: [
          {
            id: "0195a1b2-3c4d-7e8f-9a0b-000000000011",
            productId: "0195a1b2-3c4d-7e8f-9a0b-000000000010",
            sku: "SHIRT-1",
            options: {},
            priceMinor: 50000,
            stockOnHand: 10,
            lowStockThreshold: 2,
            status: "active" as const,
            fields: {},
            archivedAt: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      };
      expect(summarizeProductDetail(detail, "BDT")?.priceRangeLabel).toBe("৳500");
      expect(summarizeProductDetail(detail, null)?.priceRangeLabel).toBe("500");
    });
  });

  describe("error cases", () => {
    it("maps 409 duplicate SKU and 422 custom-field errors onto exact rendered field paths", () => {
      const dupErr = new ApiError({
        status: 409,
        code: "DUPLICATE_SKU",
        message: "Duplicate SKU",
        details: [{ field: "variants.1.sku", message: "SKU already exists" }],
      });
      expect(
        mapCommerceApiErrors(dupErr, "Fallback", {
          renderedFields: ["variants.*.sku", "fields.*"],
        })
      ).toEqual({
        formError: null,
        fieldErrors: { "variants.1.sku": "SKU already exists" },
        isUnauthorized: false,
      });

      const customFieldErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid field",
        details: [{ field: "fields.brand", message: "Brand is required" }],
      });
      expect(
        mapCommerceApiErrors(customFieldErr, "Fallback", {
          renderedFields: ["variants.*.sku", "fields.*"],
        })
      ).toEqual({
        formError: null,
        fieldErrors: { "fields.brand": "Brand is required" },
        isUnauthorized: false,
      });
    });

    it("keeps server message when any detail targets an unrendered field, matches SKU_TAKEN by SKU, and suppresses 401", () => {
      expect(mapCommerceApiErrors(null, "Fallback")).toEqual({
        formError: null,
        fieldErrors: {},
        isUnauthorized: false,
      });

      const unrenderedErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [
          { field: "customerId", message: "Customer is required" },
          { field: "lines.0.quantity", message: "Only 2 of TEE-S left" },
        ],
      });
      expect(
        mapCommerceApiErrors(unrenderedErr, "Could not create order.", {
          renderedFields: ["customerId", "items.*.quantity"],
        })
      ).toEqual({
        formError: "Validation failed: Only 2 of TEE-S left",
        fieldErrors: { customerId: "Customer is required" },
        isUnauthorized: false,
      });

      const skuTakenErr = new ApiError({
        status: 409,
        code: "SKU_TAKEN",
        message: 'SKU "TEE-M" is already in use',
        details: [{ field: "sku", message: "Duplicate SKU" }],
      });
      expect(
        mapCommerceApiErrors(skuTakenErr, "Could not create product.", {
          renderedFields: ["variants.*.sku"],
          variantSkus: ["TEE-S", "TEE-M"],
        })
      ).toEqual({
        formError: null,
        fieldErrors: { "variants.1.sku": 'SKU "TEE-M" is already in use.' },
        isUnauthorized: false,
      });

      const stockErr = new ApiError({
        status: 409,
        code: "INSUFFICIENT_STOCK",
        message: "Insufficient stock",
        details: [{ field: "lines.0.quantity", message: "Only 1 of TEE-S left" }],
      });
      expect(
        mapCommerceApiErrors(stockErr, "Could not create order.", {
          renderedFields: ["customerId"],
        })
      ).toEqual({
        formError: "Not enough stock available for one or more items.: Only 1 of TEE-S left",
        fieldErrors: {},
        isUnauthorized: false,
      });

      const unauthorizedErr = new ApiError({
        status: 401,
        code: "UNAUTHORIZED",
        message: "Session expired",
      });
      expect(mapCommerceApiErrors(unauthorizedErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: {},
        isUnauthorized: true,
      });
    });

    it("denies product creation when office.commerce.product.create is absent", () => {
      const tenantId = "0195a1b2-3c4d-7e8f-9a0b-000000000002";
      const officeId = "0195a1b2-3c4d-7e8f-9a0b-000000000003";
      const snapshot: AccessSnapshotDto = {
        catalogVersion: "1.0.0",
        subject: {
          userId: "0195a1b2-3c4d-7e8f-9a0b-000000000099",
          email: "viewer@qrew.demo",
          name: "Viewer",
        },
        grants: [
          {
            scope: { type: "office", tenantId, officeId },
            permissions: ["office.commerce.product.read"],
          },
        ],
        entitlements: [{ tenantId, officeId, modules: ["commerce"] }],
        issuedAt: "2026-01-01T00:00:00.000Z",
        expiresAt: "2099-01-01T00:00:00.000Z",
      };
      expect(
        can(snapshot, "office.commerce.product.create", { type: "office", tenantId, officeId })
          .allowed
      ).toBe(false);
    });
  });
});

describe("low-stock threshold input", () => {
  describe("happy paths", () => {
    it("reads a whole number, 0 included", () => {
      expect(parseLowStockInput("4")).toEqual({ ok: true, value: 4 });
      expect(parseLowStockInput("0")).toEqual({ ok: true, value: 0 });
    });
  });

  describe("edge cases", () => {
    it("leaves a blank out, and new rows start blank, so the office default applies", () => {
      expect(parseLowStockInput("  ")).toEqual({ ok: true, value: undefined });
      expect(generateVariantRows("Tee", [], []).rows[0]?.lowStockThreshold).toBe("");
    });
  });

  describe("error cases", () => {
    it("refuses a negative number, a fraction and text", () => {
      for (const input of ["-1", "1.5", "abc"]) expect(parseLowStockInput(input).ok).toBe(false);
    });
  });
});
