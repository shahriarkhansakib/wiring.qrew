import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  CommerceAnalyticsDtoSchema,
  OrderDetailDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { uuidV7 } from "@/lib/uuid-v7";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Commerce Analytics MSW contract (Qrew #18)", () => {
  describe("happy paths", () => {
    it("returns a 30-day default series matching orders and excludes cancelled orders from revenue", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);
      const tenantId = SEED_IDS.tenant.sst;
      const officeId = SEED_IDS.office.chittagong;

      const defaultAnalytics = CommerceAnalyticsDtoSchema.parse(
        await api.commerce.getAnalytics(tenantId, officeId)
      );
      expect(defaultAnalytics.revenueByDay).toHaveLength(30);
      expect(defaultAnalytics.lowStockCount).toBeGreaterThanOrEqual(0);

      // Query the seeded March 2026 range (4 seeded orders: 2 pending, 1 confirmed, 1 delivered).
      const march = CommerceAnalyticsDtoSchema.parse(
        await api.commerce.getAnalytics(tenantId, officeId, {
          from: "2026-03-01",
          to: "2026-03-05",
        })
      );
      expect(march.revenueByDay).toHaveLength(5);
      expect(march.totals.orderCount).toBe(4);
      expect(march.ordersByStatus.pending).toBe(2);
      expect(march.ordersByStatus.confirmed).toBe(1);
      expect(march.ordersByStatus.delivered).toBe(1);
      expect(march.ordersByStatus.cancelled).toBe(0);
      expect(march.topVariants.length).toBeGreaterThan(0);

      // Verify totals match the orders list for the same range.
      const orders = await api.commerce.listOrders(tenantId, officeId, { page: 1, pageSize: 50 });
      const expectedGoodsRevenue = orders.items.reduce(
        (sum, o) => sum + (o.subtotalMinor - o.discountMinor),
        0
      );
      expect(march.totals.revenueMinor).toBe(expectedGoodsRevenue);
      expect(march.totals.averageOrderMinor).toBe(Math.round(expectedGoodsRevenue / 4));

      // Cancel one pending order and verify revenue drops while ordersByStatus.cancelled increments.
      const pendingOrder = orders.items.find((o) => o.status === "pending")!;
      OrderDetailDtoSchema.parse(
        await api.commerce.cancelOrder(tenantId, officeId, pendingOrder.id, {
          reason: "Customer changed mind",
        })
      );

      const afterCancel = CommerceAnalyticsDtoSchema.parse(
        await api.commerce.getAnalytics(tenantId, officeId, {
          from: "2026-03-01",
          to: "2026-03-05",
        })
      );
      expect(afterCancel.totals.orderCount).toBe(3);
      expect(afterCancel.ordersByStatus.cancelled).toBe(1);
      expect(afterCancel.totals.revenueMinor).toBe(
        expectedGoodsRevenue - (pendingOrder.subtotalMinor - pendingOrder.discountMinor)
      );
    });
  });

  describe("edge cases", () => {
    it("supports a single-day range (from === to) and fills zero days", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const singleDay = CommerceAnalyticsDtoSchema.parse(
        await api.commerce.getAnalytics(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong, {
          from: "2026-03-02",
          to: "2026-03-02",
        })
      );
      expect(singleDay.revenueByDay).toEqual([
        { date: "2026-03-02", revenueMinor: 0, orderCount: 0 },
      ]);
      expect(singleDay.totals.orderCount).toBe(0);
      expect(singleDay.totals.revenueMinor).toBe(0);
      expect(singleDay.totals.averageOrderMinor).toBe(0);
      expect(singleDay.topVariants).toEqual([]);
    });

    it("returns zeros and empty topVariants when mock_empty=1", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);
      setMockControls({ empty: true });

      const empty = CommerceAnalyticsDtoSchema.parse(
        await api.commerce.getAnalytics(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong, {
          from: "2026-03-01",
          to: "2026-03-03",
        })
      );
      expect(empty.revenueByDay).toHaveLength(3);
      expect(empty.totals).toEqual({
        revenueMinor: 0,
        orderCount: 0,
        averageOrderMinor: 0,
        newCustomers: 0,
      });
      expect(empty.topVariants).toEqual([]);
      expect(empty.lowStockCount).toBe(0);
    });

    it("accepts a 366-day range (maximum allowed)", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const fullYear = CommerceAnalyticsDtoSchema.parse(
        await api.commerce.getAnalytics(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong, {
          from: "2025-01-01",
          to: "2026-01-01",
        })
      );
      expect(fullYear.revenueByDay).toHaveLength(366);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR when from is after to", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      await expect(
        api.commerce.getAnalytics(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong, {
          from: "2026-03-10",
          to: "2026-03-01",
        })
      ).rejects.toSatisfy((err: unknown) => isApiError(err) && err.status === 422);
    });

    it("returns 422 VALIDATION_ERROR when range exceeds 366 days", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const res = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/commerce/analytics?from=2025-01-01&to=2026-01-02`
      );
      expect(res.status).toBe(422);
      const parsed = ApiErrorSchema.parse(res.body);
      expect(parsed.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 422 VALIDATION_ERROR for an invalid date string", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const res = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/commerce/analytics?from=not-a-date`
      );
      expect(res.status).toBe(422);
      ApiErrorSchema.parse(res.body);
    });

    it("returns 403 FORBIDDEN when caller lacks office.commerce.order.read or stock.read", async () => {
      const db = getStore();
      const orderOnlyUser = db.createPlatformUser({
        name: "Order Viewer",
        email: "order-only@sst.com",
        platformRole: "Platform User",
      });
      db.setCurrentUser(SEED_IDS.user.rafiq);
      db.data.tenantMembers.push({
        id: uuidV7(),
        tenantId: SEED_IDS.tenant.sst,
        userId: orderOnlyUser.id,
        tenantRole: "Minimal",
        status: "Active",
        joinedAt: "2026-01-01",
      });
      const orderOnlyRole = await api.office.roles.create(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        {
          key: "orders_only_viewer",
          name: "Orders Only",
          permissions: ["office.commerce.order.read"],
        }
      );
      await api.office.roles.assignMember(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong, {
        email: orderOnlyUser.email,
        roleId: orderOnlyRole.id,
      });

      db.setCurrentUser(orderOnlyUser.id);
      const res = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/commerce/analytics`
      );
      expect(res.status).toBe(403);
      const parsed = ApiErrorSchema.parse(res.body);
      expect(parsed.error.code).toBe("FORBIDDEN");
    });

    it("returns 404 for an unknown office", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const res = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${UNKNOWN_UUID_V7}/commerce/analytics`
      );
      expect(res.status).toBe(404);
      ApiErrorSchema.parse(res.body);
    });
  });
});
