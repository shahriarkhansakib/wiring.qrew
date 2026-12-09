import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  EcommerceCustomerDtoSchema,
  EcommerceOrderDtoSchema,
  EcommerceProductDtoSchema,
  EcommerceReviewDtoSchema,
  EcommerceSupplierDtoSchema,
  MAX_PRODUCT_IMAGE_BYTES,
  OFFICE_ERROR_CODES,
  PaginatedEcommerceCustomersResponseSchema,
  PaginatedEcommerceOrdersResponseSchema,
  PaginatedEcommerceProductsResponseSchema,
  PaginatedEcommerceReviewsResponseSchema,
  PaginatedEcommerceSuppliersResponseSchema,
  PaginatedStockMovementsResponseSchema,
  PresignProductImageResponseSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();
const OFFICE_ID = SEED_IDS.office.chittagong;
const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office E-commerce MSW contract", () => {
  describe("happy paths", () => {
    it("lists seeded products, stock movements, orders, reviews, customers, and suppliers", async () => {
      const products = PaginatedEcommerceProductsResponseSchema.parse(
        await api.office.ecommerce.products.list(OFFICE_ID)
      );
      expect(products.items.length).toBeGreaterThan(0);

      const movements = PaginatedStockMovementsResponseSchema.parse(
        await api.office.ecommerce.stockMovements.list(OFFICE_ID)
      );
      expect(movements.items.length).toBeGreaterThan(0);

      const orders = PaginatedEcommerceOrdersResponseSchema.parse(
        await api.office.ecommerce.orders.list(OFFICE_ID)
      );
      expect(orders.items.length).toBeGreaterThan(0);

      const reviews = PaginatedEcommerceReviewsResponseSchema.parse(
        await api.office.ecommerce.reviews.list(OFFICE_ID)
      );
      expect(reviews.items.length).toBeGreaterThan(0);

      const customers = PaginatedEcommerceCustomersResponseSchema.parse(
        await api.office.ecommerce.customers.list(OFFICE_ID)
      );
      expect(customers.items.length).toBeGreaterThan(0);

      const suppliers = PaginatedEcommerceSuppliersResponseSchema.parse(
        await api.office.ecommerce.suppliers.list(OFFICE_ID)
      );
      expect(suppliers.items.length).toBeGreaterThan(0);
    });

    it("supports presigned product image upload and attaches objectKey to created product", async () => {
      const presigned = PresignProductImageResponseSchema.parse(
        await api.office.ecommerce.media.presign(OFFICE_ID, {
          fileName: "jar.png",
          mimeType: "image/png",
          sizeBytes: 16,
        })
      );
      expect(presigned.method).toBe("PUT");
      expect(presigned.assetUrl.startsWith("data:")).toBe(false);

      const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0, 0, 0, 0]);
      await api.office.ecommerce.media.upload(presigned.uploadUrl, bytes.buffer, presigned.headers);

      const created = EcommerceProductDtoSchema.parse(
        await api.office.ecommerce.products.create(OFFICE_ID, {
          name: "Mustard Oil",
          sku: "QW-OIL-500",
          priceMinor: 42000,
          category: "Food & Beverage",
          description: "Cold-pressed mustard oil.",
          minimum: 5,
          initialStock: 10,
          imageObjectKey: presigned.objectKey,
        })
      );
      expect(created.image?.objectKey).toBe(presigned.objectKey);
      expect(created.image?.url).toBe(presigned.assetUrl);
      expect(created.stock).toBe(10);
    });

    it("adjusts stock, creates/transitions orders, toggles reviews, and soft-archives/restores records", async () => {
      const created = EcommerceProductDtoSchema.parse(
        await api.office.ecommerce.products.create(OFFICE_ID, {
          name: "Clay Mug",
          sku: "QW-MUG-001",
          priceMinor: 25000,
          category: "Home & Lifestyle",
          description: "Handcrafted terracotta mug.",
          minimum: 2,
          initialStock: 5,
        })
      );

      const added = EcommerceProductDtoSchema.parse(
        await api.office.ecommerce.products.adjustStock(OFFICE_ID, created.id, {
          action: "add",
          quantity: 4,
          reason: "Manual Restock",
        })
      );
      expect(added.stock).toBe(9);

      const order = EcommerceOrderDtoSchema.parse(
        await api.office.ecommerce.orders.create(OFFICE_ID, {
          customerName: "Ayesha Akter",
          email: "ayesha@example.com",
          productId: created.id,
          quantity: 2,
          status: "Pending",
        })
      );
      expect(order.totalMinor).toBe(50000);
      expect(order.stockCommitted).toBe(true);

      const shipped = EcommerceOrderDtoSchema.parse(
        await api.office.ecommerce.orders.updateStatus(OFFICE_ID, order.id, { status: "Shipped" })
      );
      expect(shipped.stockDeducted).toBe(true);

      const archived = EcommerceProductDtoSchema.parse(
        await api.office.ecommerce.products.archive(OFFICE_ID, created.id, { archived: true })
      );
      expect(archived.lifecycleStatus).toBe("archived");

      const restored = EcommerceProductDtoSchema.parse(
        await api.office.ecommerce.products.archive(OFFICE_ID, created.id, { archived: false })
      );
      expect(restored.lifecycleStatus).toBe("active");

      const customer = EcommerceCustomerDtoSchema.parse(
        await api.office.ecommerce.customers.create(OFFICE_ID, {
          name: "Kamal Uddin",
          email: "kamal@example.com",
        })
      );
      const archivedCustomer = EcommerceCustomerDtoSchema.parse(
        await api.office.ecommerce.customers.archive(OFFICE_ID, customer.id, { archived: true })
      );
      expect(archivedCustomer.lifecycleStatus).toBe("archived");

      const supplier = EcommerceSupplierDtoSchema.parse(
        await api.office.ecommerce.suppliers.create(OFFICE_ID, {
          name: "Sylhet Bamboo Co",
          email: "info@sylhet-bamboo.example",
        })
      );
      const updatedSupplier = EcommerceSupplierDtoSchema.parse(
        await api.office.ecommerce.suppliers.update(OFFICE_ID, supplier.id, { status: "Inactive" })
      );
      expect(updatedSupplier.status).toBe("Inactive");

      const reviews = await api.office.ecommerce.reviews.list(OFFICE_ID);
      const toggled = EcommerceReviewDtoSchema.parse(
        await api.office.ecommerce.reviews.updateStatus(OFFICE_ID, reviews.items[0].id, {
          status: reviews.items[0].status === "Published" ? "Hidden" : "Published",
        })
      );
      expect(toggled.status).not.toBe(reviews.items[0].status);
    });
  });

  describe("edge cases", () => {
    it("supports dynamic configured fields on products and preserves Unicode/Bangla text", async () => {
      const store = getStore();
      const cfg = store.getOfficeWorkspaceConfig(OFFICE_ID);
      store.saveOfficeWorkspaceConfig(OFFICE_ID, {
        ...cfg,
        pages: {
          ...cfg.pages,
          products: {
            ...cfg.pages.products,
            fields: [
              ...cfg.pages.products.fields,
              {
                key: "originRegion",
                label: "Origin Region",
                type: "text",
                required: true,
                showInTable: true,
                showInForm: true,
                showInDetails: true,
              },
            ],
          },
        },
      });

      const created = EcommerceProductDtoSchema.parse(
        await api.office.ecommerce.products.create(OFFICE_ID, {
          name: "সুন্দরবন মধু (Special)",
          sku: "QW-BN-01",
          priceMinor: 120000,
          category: "Food & Beverage",
          description: "খাঁটি প্রাকৃতিক মধু",
          minimum: 3,
          fields: { originRegion: "খুলনা" },
        })
      );
      expect(created.fields.originRegion).toBe("খুলনা");
    });
  });

  describe("error cases", () => {
    it("rejects invalid image MIME types, >2MB presigns, client currency, and duplicate SKU", async () => {
      const badMime = await rawRequest(`/offices/${OFFICE_ID}/ecommerce/media/presign`, {
        method: "POST",
        body: { fileName: "doc.pdf", mimeType: "application/pdf", sizeBytes: 100 },
      });
      expect(badMime.status).toBe(422);
      expect(ApiErrorSchema.parse(badMime.body).error.code).toBe("VALIDATION_ERROR");

      const tooBig = await rawRequest(`/offices/${OFFICE_ID}/ecommerce/media/presign`, {
        method: "POST",
        body: { fileName: "huge.png", mimeType: "image/png", sizeBytes: MAX_PRODUCT_IMAGE_BYTES + 1 },
      });
      expect(tooBig.status).toBe(422);

      const withCurrency = await rawRequest(`/offices/${OFFICE_ID}/ecommerce/products`, {
        method: "POST",
        body: {
          name: "Bad",
          sku: "QW-BAD-1",
          priceMinor: 100,
          currency: "BDT",
          category: "Food & Beverage",
          description: "Should fail .strict()",
          minimum: 1,
        },
      });
      expect(withCurrency.status).toBe(422);

      const dupSku = await rawRequest(`/offices/${OFFICE_ID}/ecommerce/products`, {
        method: "POST",
        body: {
          name: "Duplicate",
          sku: "QW-HNY-250",
          priceMinor: 1000,
          category: "Food & Beverage",
          description: "Duplicate SKU",
          minimum: 1,
        },
      });
      expect(dupSku.status).toBe(409);
      expect(ApiErrorSchema.parse(dupSku.body).error.code).toBe(
        OFFICE_ERROR_CODES.productSkuConflict
      );
    });

    it("enforces 409 OFFICE_RECORD_ARCHIVED on edits and 404 on unknown IDs", async () => {
      const list = await api.office.ecommerce.products.list(OFFICE_ID);
      const target = list.items[0];
      await api.office.ecommerce.products.archive(OFFICE_ID, target.id, { archived: true });

      const editArchived = await rawRequest(
        `/offices/${OFFICE_ID}/ecommerce/products/${target.id}`,
        { method: "PATCH", body: { name: "Should fail" } }
      );
      expect(editArchived.status).toBe(409);
      expect(ApiErrorSchema.parse(editArchived.body).error.code).toBe(
        OFFICE_ERROR_CODES.recordArchived
      );

      const unknownOffice = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/ecommerce/products`);
      expect(unknownOffice.status).toBe(404);
      expect(ApiErrorSchema.parse(unknownOffice.body).error.code).toBe(
        OFFICE_ERROR_CODES.officeNotFound
      );
    });
  });
});
