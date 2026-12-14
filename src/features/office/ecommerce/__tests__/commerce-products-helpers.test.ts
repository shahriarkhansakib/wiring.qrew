import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { AccessSnapshotDto, ProductDetailDto } from "@/contracts";
import { can } from "@/lib/access";
import {
  generateVariantRows,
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
    it("produces a single default variant when no options are configured", () => {
      const result = generateVariantRows("Mug", []);
      expect(result.optionNames).toEqual([]);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]?.options).toEqual({});
      expect(result.rows[0]?.sku).toBe("MUG-01");

      const emptyNameResult = generateVariantRows("", []);
      expect(emptyNameResult.rows[0]?.sku).toBe("");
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
    it("maps 409 duplicate SKU and 422 custom-field errors onto exact field paths", () => {
      const dupErr = new ApiError({
        status: 409,
        code: "DUPLICATE_SKU",
        message: "Duplicate SKU",
        details: [{ field: "variants.1.sku", message: "SKU already exists" }],
      });
      expect(mapCommerceApiErrors(dupErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { "variants.1.sku": "SKU already exists" },
      });

      const customFieldErr = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Invalid field",
        details: [{ field: "fields.brand", message: "Brand is required" }],
      });
      expect(mapCommerceApiErrors(customFieldErr, "Fallback")).toEqual({
        formError: null,
        fieldErrors: { "fields.brand": "Brand is required" },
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
