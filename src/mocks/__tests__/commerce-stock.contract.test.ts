import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  LowStockListDtoSchema,
  MAX_STOCK,
  ProductDetailDtoSchema,
  StockMovementDtoSchema,
  StockMovementListDtoSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantAndOffice(): { tenantId: string; officeId: string } {
  const store = getStore();
  for (const tenant of store.getTenants()) {
    const office = store.getOfficesByTenant(tenant.id)[0];
    if (office) return { tenantId: tenant.id, officeId: office.id };
  }
  throw new Error("Expected at least one seeded tenant and office");
}

describe("Commerce Stock MSW contract", () => {
  describe("happy paths", () => {
    it("receives 10, adjusts -1 with note, and lists both movements newest first", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const product = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Stock Ledger Hoodie",
          optionNames: [],
          fields: {},
          variants: [
            {
              sku: "HOODIE-01",
              options: {},
              priceMinor: 4500,
              initialStock: 5,
              lowStockThreshold: 10,
              fields: {},
            },
          ],
        })
      );
      const variant = product.variants[0]!;

      const received = StockMovementDtoSchema.parse(
        await api.commerce.receiveStock(tenantId, officeId, variant.id, {
          quantity: 10,
          note: "Vendor delivery #22",
        })
      );
      expect(received.delta).toBe(10);
      expect(received.reason).toBe("receive");
      expect(received.stockAfter).toBe(15);

      const adjusted = StockMovementDtoSchema.parse(
        await api.commerce.adjustStock(tenantId, officeId, variant.id, {
          delta: -1,
          note: "Cycle count discrepancy",
        })
      );
      expect(adjusted.delta).toBe(-1);
      expect(adjusted.reason).toBe("adjust");
      expect(adjusted.note).toBe("Cycle count discrepancy");
      expect(adjusted.stockAfter).toBe(14);

      const movements = StockMovementListDtoSchema.parse(
        await api.commerce.listStockMovements(tenantId, officeId, {
          variantId: variant.id,
          page: 1,
          pageSize: 10,
        })
      );
      expect(movements.items.map((m) => [m.reason, m.delta, m.stockAfter])).toEqual([
        ["adjust", -1, 14],
        ["receive", 10, 15],
        ["opening", 5, 5],
      ]);

      const adjustOnly = StockMovementListDtoSchema.parse(
        await api.commerce.listStockMovements(tenantId, officeId, {
          productId: product.id,
          reason: "adjust",
        })
      );
      expect(adjustOnly.items).toHaveLength(1);
      expect(adjustOnly.items[0]!.id).toBe(adjusted.id);
    });

    it("lists active low-stock variants sorted furthest below threshold first", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const lowProduct = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Critical Cap",
          optionNames: ["Size"],
          fields: {},
          variants: [
            {
              sku: "CAP-S",
              options: { Size: "S" },
              priceMinor: 1200,
              initialStock: 1,
              lowStockThreshold: 10,
              fields: {},
            },
            {
              sku: "CAP-M",
              options: { Size: "M" },
              priceMinor: 1200,
              initialStock: 8,
              lowStockThreshold: 10,
              fields: {},
            },
          ],
        })
      );

      const lowList = LowStockListDtoSchema.parse(
        await api.commerce.listLowStock(tenantId, officeId, { page: 1, pageSize: 20 })
      );
      const skus = lowList.items.map((v) => v.sku);
      expect(skus).toContain("CAP-S");
      expect(skus).toContain("CAP-M");
      expect(skus.indexOf("CAP-S")).toBeLessThan(skus.indexOf("CAP-M"));
      expect(lowList.items.find((v) => v.id === lowProduct.variants[0]!.id)?.productName).toBe(
        "Critical Cap"
      );
    });
  });

  describe("edge cases", () => {
    it("allows adjusting stock down to exactly 0 and receiving without a note", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const product = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Zero Edge Bottle",
          optionNames: [],
          fields: {},
          variants: [
            {
              sku: "BOTTLE-01",
              options: {},
              priceMinor: 1500,
              initialStock: 3,
              lowStockThreshold: 2,
              fields: {},
            },
          ],
        })
      );
      const variant = product.variants[0]!;

      const received = StockMovementDtoSchema.parse(
        await api.commerce.receiveStock(tenantId, officeId, variant.id, { quantity: 2 })
      );
      expect(received.note).toBeNull();
      expect(received.stockAfter).toBe(5);

      const adjustedToZero = StockMovementDtoSchema.parse(
        await api.commerce.adjustStock(tenantId, officeId, variant.id, {
          delta: -5,
          note: "Clear out damaged batch",
        })
      );
      expect(adjustedToZero.stockAfter).toBe(0);

      const refreshed = ProductDetailDtoSchema.parse(
        await api.commerce.getProduct(tenantId, officeId, product.id)
      );
      expect(refreshed.variants[0]!.stockOnHand).toBe(0);
    });

    it("rejects adjust and receive on an archived variant with 409 RECORD_ARCHIVED", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const product = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Archived Scarf",
          optionNames: [],
          fields: {},
          variants: [
            {
              sku: "SCARF-01",
              options: {},
              priceMinor: 2000,
              initialStock: 5,
              lowStockThreshold: 1,
              fields: {},
            },
          ],
        })
      );
      const variant = product.variants[0]!;
      await api.commerce.archiveVariant(tenantId, officeId, variant.id);

      let adjustError: unknown;
      try {
        await api.commerce.adjustStock(tenantId, officeId, variant.id, {
          delta: 1,
          note: "Should fail",
        });
      } catch (err) {
        adjustError = err;
      }
      expect(isApiError(adjustError)).toBe(true);
      if (isApiError(adjustError)) {
        expect(adjustError.status).toBe(409);
        expect(adjustError.code).toBe("RECORD_ARCHIVED");
      }

      let receiveError: unknown;
      try {
        await api.commerce.receiveStock(tenantId, officeId, variant.id, { quantity: 5 });
      } catch (err) {
        receiveError = err;
      }
      expect(isApiError(receiveError)).toBe(true);
      if (isApiError(receiveError)) {
        expect(receiveError.status).toBe(409);
        expect(receiveError.code).toBe("RECORD_ARCHIVED");
      }
    });
  });

  describe("error cases", () => {
    it("returns 409 INSUFFICIENT_STOCK when adjusting below 0, leaving stock and movements unchanged", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const product = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Limited Pin",
          optionNames: [],
          fields: {},
          variants: [
            {
              sku: "PIN-01",
              options: {},
              priceMinor: 500,
              initialStock: 2,
              lowStockThreshold: 1,
              fields: {},
            },
          ],
        })
      );
      const variant = product.variants[0]!;

      let caught: unknown;
      try {
        await api.commerce.adjustStock(tenantId, officeId, variant.id, {
          delta: -3,
          note: "Over-deduction",
        });
      } catch (err) {
        caught = err;
      }
      expect(isApiError(caught)).toBe(true);
      if (isApiError(caught)) {
        expect(caught.status).toBe(409);
        expect(caught.code).toBe("INSUFFICIENT_STOCK");
      }

      const refreshed = ProductDetailDtoSchema.parse(
        await api.commerce.getProduct(tenantId, officeId, product.id)
      );
      expect(refreshed.variants[0]!.stockOnHand).toBe(2);

      const movements = StockMovementListDtoSchema.parse(
        await api.commerce.listStockMovements(tenantId, officeId, { variantId: variant.id })
      );
      expect(movements.items).toHaveLength(1);
      expect(movements.items[0]!.reason).toBe("opening");
    });

    it("returns 422 VALIDATION_ERROR for delta 0, missing note, quantity 0, and exceeding MAX_STOCK", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const list = await api.commerce.listProducts(tenantId, officeId);
      const detail = await api.commerce.getProduct(tenantId, officeId, list.items[0]!.id);
      const variant = detail.variants[0]!;

      const zeroDeltaRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/variants/${variant.id}/stock/adjust`,
        { method: "POST", body: { delta: 0, note: "Invalid zero" } }
      );
      expect(zeroDeltaRes.status).toBe(422);
      expect(ApiErrorSchema.parse(zeroDeltaRes.body).error.code).toBe("VALIDATION_ERROR");

      const missingNoteRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/variants/${variant.id}/stock/adjust`,
        { method: "POST", body: { delta: 1, note: "   " } }
      );
      expect(missingNoteRes.status).toBe(422);
      expect(ApiErrorSchema.parse(missingNoteRes.body).error.code).toBe("VALIDATION_ERROR");

      const zeroQtyRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/variants/${variant.id}/stock/receive`,
        { method: "POST", body: { quantity: 0 } }
      );
      expect(zeroQtyRes.status).toBe(422);
      expect(ApiErrorSchema.parse(zeroQtyRes.body).error.code).toBe("VALIDATION_ERROR");

      const overflowRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/variants/${variant.id}/stock/receive`,
        { method: "POST", body: { quantity: MAX_STOCK } }
      );
      expect(overflowRes.status).toBe(422);
      expect(ApiErrorSchema.parse(overflowRes.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 404 VARIANT_NOT_FOUND for an unknown variant id", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const missingId = "019a0000-0000-7000-8000-000000000999";

      const res = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/variants/${missingId}/stock/adjust`,
        { method: "POST", body: { delta: 1, note: "Missing variant" } }
      );
      expect(res.status).toBe(404);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("VARIANT_NOT_FOUND");
    });
  });
});
