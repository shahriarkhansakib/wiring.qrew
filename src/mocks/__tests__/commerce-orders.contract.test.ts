import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  CustomerDetailDtoSchema,
  OrderDetailDtoSchema,
  OrderListDtoSchema,
  ProductDetailDtoSchema,
  StockMovementListDtoSchema,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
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

function secondOfficeForTenant(tenantId: string): string | null {
  const offices = getStore().getOfficesByTenant(tenantId);
  return offices[1]?.id ?? null;
}

describe("Commerce Orders MSW contract", () => {
  describe("happy paths", () => {
    it("filters the list by source", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const all = await api.commerce.listOrders(tenantId, officeId, { pageSize: 100 });
      for (const source of ["web", "admin"] as const) {
        const list = await api.commerce.listOrders(tenantId, officeId, { source, pageSize: 100 });
        expect(list.items.map((o) => o.id)).toEqual(
          all.items.filter((o) => o.source === source).map((o) => o.id)
        );
      }
    });

    it("creates a 2-item order for a new customer, confirms, ships, and delivers", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const customer = CustomerDetailDtoSchema.parse(
        await api.commerce.createCustomer(tenantId, officeId, {
          name: "Nadia Rahman",
          phone: "+8801712345678",
          email: "nadia@example.com",
          fields: {},
        })
      );

      const product = ProductDetailDtoSchema.parse(
        await api.commerce.createProduct(tenantId, officeId, {
          name: "Linen Shirt",
          optionNames: ["Size"],
          fields: {},
          variants: [
            {
              sku: "LINEN-S",
              options: { Size: "S" },
              priceMinor: 1500,
              initialStock: 10,
              lowStockThreshold: 2,
              fields: {},
            },
            {
              sku: "LINEN-M",
              options: { Size: "M" },
              priceMinor: 1800,
              initialStock: 8,
              lowStockThreshold: 2,
              fields: {},
            },
          ],
        })
      );
      const v1 = product.variants[0]!;
      const v2 = product.variants[1]!;

      const created = OrderDetailDtoSchema.parse(
        await api.commerce.createOrder(
          tenantId,
          officeId,
          {
            customerId: customer.id,
            items: [
              { variantId: v1.id, quantity: 2 },
              { variantId: v2.id, quantity: 1 },
            ],
            shippingAddress: "Banani Road 11, Dhaka",
            note: "Fragile",
            discountMinor: 300,
            deliveryFeeMinor: 120,
          },
          uuidV7()
        )
      );

      expect(created.status).toBe("pending");
      expect(created.source).toBe("admin");
      expect(created.storefrontChannelId).toBeNull();
      expect(created.subtotalMinor).toBe(1500 * 2 + 1800);
      expect(created.totalMinor).toBe(4800 - 300 + 120);
      expect(created.items).toHaveLength(2);

      // Stock deducted & movements recorded
      const updatedProduct = await api.commerce.getProduct(tenantId, officeId, product.id);
      expect(updatedProduct.variants[0]!.stockOnHand).toBe(8);
      expect(updatedProduct.variants[1]!.stockOnHand).toBe(7);

      const movements = StockMovementListDtoSchema.parse(
        await api.commerce.listStockMovements(tenantId, officeId, {
          productId: product.id,
          reason: "order",
        })
      );
      expect(movements.items).toHaveLength(2);
      expect(movements.items.every((m) => m.orderId === created.id)).toBe(true);

      // List filters
      const listBySearch = OrderListDtoSchema.parse(
        await api.commerce.listOrders(tenantId, officeId, {
          status: "pending",
          customerId: customer.id,
          search: `#${created.number}`,
        })
      );
      expect(listBySearch.items.map((o) => o.id)).toContain(created.id);

      // Status transitions: pending -> confirmed -> shipped -> delivered
      const confirmed = OrderDetailDtoSchema.parse(
        await api.commerce.updateOrderStatus(tenantId, officeId, created.id, {
          status: "confirmed",
        })
      );
      expect(confirmed.status).toBe("confirmed");

      const shipped = OrderDetailDtoSchema.parse(
        await api.commerce.updateOrderStatus(tenantId, officeId, created.id, {
          status: "shipped",
        })
      );
      expect(shipped.status).toBe("shipped");

      const delivered = OrderDetailDtoSchema.parse(
        await api.commerce.updateOrderStatus(tenantId, officeId, created.id, {
          status: "delivered",
        })
      );
      expect(delivered.status).toBe("delivered");

      const fetched = OrderDetailDtoSchema.parse(
        await api.commerce.getOrder(tenantId, officeId, created.id)
      );
      expect(fetched.status).toBe("delivered");
      expect(fetched.source).toBe("admin");
      expect(fetched.storefrontChannelId).toBeNull();

      // Seeded orders include both admin and web (with storefrontChannelId) sources
      const allOrders = OrderListDtoSchema.parse(await api.commerce.listOrders(tenantId, officeId));
      const webOrders = allOrders.items.filter((o) => o.source === "web");
      const adminOrders = allOrders.items.filter((o) => o.source === "admin");
      expect(webOrders.length).toBeGreaterThan(0);
      expect(webOrders.every((o) => o.storefrontChannelId !== null)).toBe(true);
      expect(adminOrders.length).toBeGreaterThan(0);
      expect(adminOrders.every((o) => o.storefrontChannelId === null)).toBe(true);

      const webDetail = OrderDetailDtoSchema.parse(
        await api.commerce.getOrder(tenantId, officeId, webOrders[0]!.id)
      );
      expect(webDetail.source).toBe("web");
      expect(webDetail.storefrontChannelId).toBe(webOrders[0]!.storefrontChannelId);

      const customerAfter = CustomerDetailDtoSchema.parse(
        await api.commerce.getCustomer(tenantId, officeId, customer.id)
      );
      expect(customerAfter.orderCount).toBe(1);
      expect(customerAfter.totalSpentMinor).toBe(created.totalMinor);
    });

    it("cancels a confirmed order, returns stock with order_cancel movements, and excludes from customer totals", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Tariq Hasan",
        phone: "+8801812345678",
        email: null,
        fields: {},
      });

      const product = await api.commerce.createProduct(tenantId, officeId, {
        name: "Canvas Tote",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "TOTE-01",
            options: {},
            priceMinor: 900,
            initialStock: 5,
            lowStockThreshold: 1,
            fields: {},
          },
        ],
      });
      const variant = product.variants[0]!;

      const order = await api.commerce.createOrder(
        tenantId,
        officeId,
        {
          customerId: customer.id,
          items: [{ variantId: variant.id, quantity: 3 }],
          shippingAddress: null,
          note: null,
          discountMinor: 0,
          deliveryFeeMinor: 0,
        },
        uuidV7()
      );
      await api.commerce.updateOrderStatus(tenantId, officeId, order.id, { status: "confirmed" });

      const cancelled = OrderDetailDtoSchema.parse(
        await api.commerce.cancelOrder(tenantId, officeId, order.id, {
          reason: "Customer changed mind",
        })
      );
      expect(cancelled.status).toBe("cancelled");
      expect(cancelled.cancelReason).toBe("Customer changed mind");
      expect(cancelled.cancelledAt).toBeTruthy();

      const afterProduct = await api.commerce.getProduct(tenantId, officeId, product.id);
      expect(afterProduct.variants[0]!.stockOnHand).toBe(5);

      const cancelMovements = await api.commerce.listStockMovements(tenantId, officeId, {
        variantId: variant.id,
        reason: "order_cancel",
      });
      expect(cancelMovements.items).toHaveLength(1);
      expect(cancelMovements.items[0]!.delta).toBe(3);

      const customerAfter = await api.commerce.getCustomer(tenantId, officeId, customer.id);
      expect(customerAfter.orderCount).toBe(0);
      expect(customerAfter.totalSpentMinor).toBe(0);
    });
  });

  describe("edge cases", () => {
    it("merges duplicate variants in one request into a single order line", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Merge Customer",
        phone: null,
        email: null,
        fields: {},
      });
      const product = await api.commerce.createProduct(tenantId, officeId, {
        name: "Polo",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "POLO-01",
            options: {},
            priceMinor: 1200,
            initialStock: 10,
            lowStockThreshold: 2,
            fields: {},
          },
        ],
      });
      const variant = product.variants[0]!;

      const order = OrderDetailDtoSchema.parse(
        await api.commerce.createOrder(
          tenantId,
          officeId,
          {
            customerId: customer.id,
            items: [
              { variantId: variant.id, quantity: 2 },
              { variantId: variant.id, quantity: 3 },
            ],
            shippingAddress: null,
            note: null,
            discountMinor: 0,
            deliveryFeeMinor: 0,
          },
          uuidV7()
        )
      );

      expect(order.items).toHaveLength(1);
      expect(order.items[0]!.quantity).toBe(5);
      expect(order.subtotalMinor).toBe(6000);
    });

    it("replays stored order on retry with same Idempotency-Key without deducting stock twice", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Replay Customer",
        phone: null,
        email: null,
        fields: {},
      });
      const product = await api.commerce.createProduct(tenantId, officeId, {
        name: "Cap",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "CAP-IDEM",
            options: {},
            priceMinor: 500,
            initialStock: 4,
            lowStockThreshold: 1,
            fields: {},
          },
        ],
      });
      const variant = product.variants[0]!;

      const key = uuidV7();
      const payload = {
        customerId: customer.id,
        items: [{ variantId: variant.id, quantity: 2 }],
        shippingAddress: null,
        note: null,
        discountMinor: 0,
        deliveryFeeMinor: 0,
      };

      const first = await api.commerce.createOrder(tenantId, officeId, payload, key);
      const replay = await api.commerce.createOrder(tenantId, officeId, payload, key);

      expect(replay.id).toBe(first.id);
      expect(replay.number).toBe(first.number);

      const after = await api.commerce.getProduct(tenantId, officeId, product.id);
      expect(after.variants[0]!.stockOnHand).toBe(2);
    });

    it("preserves item snapshot after product name and price are edited", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Snapshot Customer",
        phone: null,
        email: null,
        fields: {},
      });
      const product = await api.commerce.createProduct(tenantId, officeId, {
        name: "Original Mug",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "MUG-SNAP",
            options: {},
            priceMinor: 750,
            initialStock: 5,
            lowStockThreshold: 1,
            fields: {},
          },
        ],
      });
      const variant = product.variants[0]!;

      const order = await api.commerce.createOrder(
        tenantId,
        officeId,
        {
          customerId: customer.id,
          items: [{ variantId: variant.id, quantity: 1 }],
          shippingAddress: null,
          note: null,
          discountMinor: 0,
          deliveryFeeMinor: 0,
        },
        uuidV7()
      );

      await api.commerce.updateProduct(tenantId, officeId, product.id, { name: "Renamed Mug" });
      await api.commerce.updateVariant(tenantId, officeId, variant.id, { priceMinor: 1200 });

      const fetched = await api.commerce.getOrder(tenantId, officeId, order.id);
      expect(fetched.items[0]!.productName).toBe("Original Mug");
      expect(fetched.items[0]!.unitPriceMinor).toBe(750);
    });

    it("keeps per-office order numbering isolated", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const secondOffice = secondOfficeForTenant(tenantId);
      if (!secondOffice) return;

      const list1 = await api.commerce.listOrders(tenantId, officeId);
      expect(list1.items.some((o) => o.number === 1001)).toBe(true);

      const cust2 = await api.commerce.createCustomer(tenantId, secondOffice, {
        name: "Office 2 Customer",
        phone: null,
        email: null,
        fields: {},
      });
      const prod2 = await api.commerce.createProduct(tenantId, secondOffice, {
        name: "Office 2 Item",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "OFF2-01",
            options: {},
            priceMinor: 500,
            initialStock: 5,
            lowStockThreshold: 1,
            fields: {},
          },
        ],
      });
      const order2 = await api.commerce.createOrder(
        tenantId,
        secondOffice,
        {
          customerId: cust2.id,
          items: [{ variantId: prod2.variants[0]!.id, quantity: 1 }],
          shippingAddress: null,
          note: null,
          discountMinor: 0,
          deliveryFeeMinor: 0,
        },
        uuidV7()
      );
      expect(order2.number).toBe(1001);
    });
  });

  describe("error cases", () => {
    it("returns 422 when Idempotency-Key header is missing", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const res = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/commerce/orders`,
        {
          method: "POST",
          body: { customerId: uuidV7(), items: [{ variantId: uuidV7(), quantity: 1 }] },
        }
      );
      expect(res.status).toBe(422);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe("VALIDATION_ERROR");
      expect(err.error.details?.[0]?.field).toBe("Idempotency-Key");
    });

    it("returns 409 IDEMPOTENCY_KEY_REUSED when same key is reused with different body", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Reuse Customer",
        phone: null,
        email: null,
        fields: {},
      });
      const product = await api.commerce.createProduct(tenantId, officeId, {
        name: "Socks",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "SOCK-01",
            options: {},
            priceMinor: 300,
            initialStock: 10,
            lowStockThreshold: 2,
            fields: {},
          },
        ],
      });
      const key = uuidV7();
      await api.commerce.createOrder(
        tenantId,
        officeId,
        {
          customerId: customer.id,
          items: [{ variantId: product.variants[0]!.id, quantity: 1 }],
          shippingAddress: null,
          note: null,
          discountMinor: 0,
          deliveryFeeMinor: 0,
        },
        key
      );

      let caught: unknown;
      try {
        await api.commerce.createOrder(
          tenantId,
          officeId,
          {
            customerId: customer.id,
            items: [{ variantId: product.variants[0]!.id, quantity: 2 }],
            shippingAddress: null,
            note: null,
            discountMinor: 0,
            deliveryFeeMinor: 0,
          },
          key
        );
      } catch (err) {
        caught = err;
      }
      expect(isApiError(caught)).toBe(true);
      if (isApiError(caught)) {
        expect(caught.status).toBe(409);
        expect(caught.code).toBe("IDEMPOTENCY_KEY_REUSED");
      }
    });

    it("returns 409 INSUFFICIENT_STOCK listing short variants and rolls back all stock", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Shortage Customer",
        phone: null,
        email: null,
        fields: {},
      });
      const product = await api.commerce.createProduct(tenantId, officeId, {
        name: "Jacket",
        optionNames: ["Size"],
        fields: {},
        variants: [
          {
            sku: "JKT-S",
            options: { Size: "S" },
            priceMinor: 3000,
            initialStock: 5,
            lowStockThreshold: 1,
            fields: {},
          },
          {
            sku: "JKT-L",
            options: { Size: "L" },
            priceMinor: 3000,
            initialStock: 2,
            lowStockThreshold: 1,
            fields: {},
          },
        ],
      });
      const [vS, vL] = product.variants;

      let caught: unknown;
      try {
        await api.commerce.createOrder(
          tenantId,
          officeId,
          {
            customerId: customer.id,
            items: [
              { variantId: vS!.id, quantity: 2 },
              { variantId: vL!.id, quantity: 4 },
            ],
            shippingAddress: null,
            note: null,
            discountMinor: 0,
            deliveryFeeMinor: 0,
          },
          uuidV7()
        );
      } catch (err) {
        caught = err;
      }
      expect(isApiError(caught)).toBe(true);
      if (isApiError(caught)) {
        expect(caught.status).toBe(409);
        expect(caught.code).toBe("INSUFFICIENT_STOCK");
        expect(caught.details).toEqual([
          {
            field: "items.1.quantity",
            message: "Only 2 of JKT-L left",
            code: "insufficient_stock",
          },
        ]);
      }

      // First variant was not deducted
      const after = await api.commerce.getProduct(tenantId, officeId, product.id);
      expect(after.variants[0]!.stockOnHand).toBe(5);
    });

    it("returns 422 when discountMinor exceeds subtotalMinor", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Discount Customer",
        phone: null,
        email: null,
        fields: {},
      });
      const product = await api.commerce.createProduct(tenantId, officeId, {
        name: "Beanie",
        optionNames: [],
        fields: {},
        variants: [
          {
            sku: "BEANIE-01",
            options: {},
            priceMinor: 400,
            initialStock: 5,
            lowStockThreshold: 1,
            fields: {},
          },
        ],
      });

      let caught: unknown;
      try {
        await api.commerce.createOrder(
          tenantId,
          officeId,
          {
            customerId: customer.id,
            items: [{ variantId: product.variants[0]!.id, quantity: 1 }],
            shippingAddress: null,
            note: null,
            discountMinor: 500,
            deliveryFeeMinor: 0,
          },
          uuidV7()
        );
      } catch (err) {
        caught = err;
      }
      expect(isApiError(caught)).toBe(true);
      if (isApiError(caught)) {
        expect(caught.status).toBe(422);
        expect(caught.details[0]?.field).toBe("discountMinor");
      }
    });

    it("returns 409 ORDER_INVALID_TRANSITION on skipped status or cancel after shipped", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const list = await api.commerce.listOrders(tenantId, officeId, { status: "pending" });
      const pendingOrder = list.items[0]!;

      // Cannot skip pending -> shipped
      let skipErr: unknown;
      try {
        await api.commerce.updateOrderStatus(tenantId, officeId, pendingOrder.id, {
          status: "shipped",
        });
      } catch (err) {
        skipErr = err;
      }
      expect(isApiError(skipErr)).toBe(true);
      if (isApiError(skipErr)) {
        expect(skipErr.status).toBe(409);
        expect(skipErr.code).toBe("ORDER_INVALID_TRANSITION");
      }

      // Advance to shipped, then try to cancel
      await api.commerce.updateOrderStatus(tenantId, officeId, pendingOrder.id, {
        status: "confirmed",
      });
      await api.commerce.updateOrderStatus(tenantId, officeId, pendingOrder.id, {
        status: "shipped",
      });

      let cancelErr: unknown;
      try {
        await api.commerce.cancelOrder(tenantId, officeId, pendingOrder.id, {
          reason: "Too late",
        });
      } catch (err) {
        cancelErr = err;
      }
      expect(isApiError(cancelErr)).toBe(true);
      if (isApiError(cancelErr)) {
        expect(cancelErr.status).toBe(409);
        expect(cancelErr.code).toBe("ORDER_INVALID_TRANSITION");
      }
    });

    it("returns 409 RECORD_ARCHIVED for archived customer and 404 ORDER_NOT_FOUND for unknown order", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const customer = await api.commerce.createCustomer(tenantId, officeId, {
        name: "Archived Cust",
        phone: null,
        email: null,
        fields: {},
      });
      await api.commerce.archiveCustomer(tenantId, officeId, customer.id);

      let archiveErr: unknown;
      try {
        await api.commerce.createOrder(
          tenantId,
          officeId,
          {
            customerId: customer.id,
            items: [{ variantId: uuidV7(), quantity: 1 }],
            shippingAddress: null,
            note: null,
            discountMinor: 0,
            deliveryFeeMinor: 0,
          },
          uuidV7()
        );
      } catch (err) {
        archiveErr = err;
      }
      expect(isApiError(archiveErr)).toBe(true);
      if (isApiError(archiveErr)) {
        expect(archiveErr.status).toBe(409);
        expect(archiveErr.code).toBe("RECORD_ARCHIVED");
      }

      let notFoundErr: unknown;
      try {
        await api.commerce.getOrder(tenantId, officeId, uuidV7());
      } catch (err) {
        notFoundErr = err;
      }
      expect(isApiError(notFoundErr)).toBe(true);
      if (isApiError(notFoundErr)) {
        expect(notFoundErr.status).toBe(404);
        expect(notFoundErr.code).toBe("ORDER_NOT_FOUND");
      }
    });
  });
});
