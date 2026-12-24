import { HttpResponse, http } from "msw";
import {
  CommerceAnalyticsQuerySchema,
  DEFAULT_SUMMARY_TIMEZONE,
  type CommerceAnalyticsDto,
  type CommerceRevenueByDayDto,
  type CommerceTopVariantDto,
  type TodayOrdersByStatusDto,
} from "@/contracts";
import { can } from "@/lib/access";
import { getCommerceOfficeState } from "../commerce-products-state";
import { getMockDb } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { buildAccessSnapshot } from "./access";

const MAX_ANALYTICS_DAYS = 366;
const DEFAULT_ANALYTICS_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function formatDayInTimeZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function parseUtcCalendarDate(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function addCalendarDays(isoDate: string, deltaDays: number): string {
  const utc = new Date(parseUtcCalendarDate(isoDate) + deltaDays * MS_PER_DAY);
  return utc.toISOString().slice(0, 10);
}

function enumerateDateRange(from: string, to: string): string[] {
  const dates: string[] = [];
  const startMs = parseUtcCalendarDate(from);
  const endMs = parseUtcCalendarDate(to);
  for (let ms = startMs; ms <= endMs; ms += MS_PER_DAY) {
    dates.push(new Date(ms).toISOString().slice(0, 10));
  }
  return dates;
}

function countInclusiveDays(from: string, to: string): number {
  return Math.floor((parseUtcCalendarDate(to) - parseUtcCalendarDate(from)) / MS_PER_DAY) + 1;
}

function isoToDayKey(iso: string, timeZone: string): string | null {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatDayInTimeZone(parsed, timeZone);
}

export const commerceAnalyticsHandlers = [
  http.get(
    "*/api/v1/tenants/:tenantId/offices/:officeId/commerce/analytics",
    ({ params, request }) => {
      const db = getMockDb();
      const resolved = resolveTenantAndOffice(db, params);
      if ("response" in resolved) return resolved.response;

      const { tenantId, officeRecord } = resolved;
      const officeId = officeRecord.id;
      const snapshot = buildAccessSnapshot(db);
      const scope = { type: "office", tenantId, officeId } as const;

      const canReadOrders = can(snapshot, "office.commerce.order.read", scope).allowed;
      const canReadStock = can(snapshot, "office.commerce.stock.read", scope).allowed;
      if (!canReadOrders || !canReadStock) {
        return errorResponse(
          403,
          "FORBIDDEN",
          "Both office.commerce.order.read and office.commerce.stock.read permissions are required."
        );
      }

      const url = new URL(request.url);
      const rawQuery: Record<string, string> = {};
      const rawFrom = url.searchParams.get("from");
      const rawTo = url.searchParams.get("to");
      if (rawFrom !== null && rawFrom !== "") rawQuery.from = rawFrom;
      if (rawTo !== null && rawTo !== "") rawQuery.to = rawTo;

      const parsedQuery = CommerceAnalyticsQuerySchema.safeParse(rawQuery);
      if (!parsedQuery.success) {
        return validationErrorResponse(parsedQuery.error, "Invalid analytics date range");
      }

      const timeZone = DEFAULT_SUMMARY_TIMEZONE;
      const todayKey = formatDayInTimeZone(new Date(), timeZone);
      const to = parsedQuery.data.to ?? todayKey;
      const from = parsedQuery.data.from ?? addCalendarDays(to, -(DEFAULT_ANALYTICS_DAYS - 1));

      if (from > to) {
        return errorResponse(422, "VALIDATION_ERROR", "Invalid analytics date range", [
          { field: "from", message: "Start date must be on or before end date" },
        ]);
      }

      const daySpan = countInclusiveDays(from, to);
      if (daySpan > MAX_ANALYTICS_DAYS) {
        return errorResponse(422, "VALIDATION_ERROR", "Date range exceeds maximum of 366 days", [
          { field: "to", message: `Date range cannot exceed ${MAX_ANALYTICS_DAYS} days` },
        ]);
      }

      const dates = enumerateDateRange(from, to);

      if (currentMockControls().empty) {
        const emptyBody: CommerceAnalyticsDto = {
          revenueByDay: dates.map((date) => ({ date, revenueMinor: 0, orderCount: 0 })),
          ordersByStatus: {
            pending: 0,
            confirmed: 0,
            shipped: 0,
            delivered: 0,
            cancelled: 0,
          },
          totals: {
            revenueMinor: 0,
            orderCount: 0,
            averageOrderMinor: 0,
            newCustomers: 0,
          },
          topVariants: [],
          lowStockCount: 0,
        };
        return HttpResponse.json(emptyBody);
      }

      const state = getCommerceOfficeState(db, tenantId, officeId);
      const dayBuckets = new Map<string, CommerceRevenueByDayDto>(
        dates.map((date) => [date, { date, revenueMinor: 0, orderCount: 0 }])
      );

      const ordersByStatus: TodayOrdersByStatusDto = {
        pending: 0,
        confirmed: 0,
        shipped: 0,
        delivered: 0,
        cancelled: 0,
      };

      let totalRevenueMinor = 0;
      let totalOrderCount = 0;

      const variantStats = new Map<
        string,
        {
          variantId: string;
          productName: string;
          sku: string;
          options: Record<string, string>;
          quantity: number;
          revenueMinor: number;
          latestOrderCreatedAt: number;
        }
      >();

      for (const order of state.orders) {
        const dayKey = isoToDayKey(order.createdAt, timeZone);
        if (!dayKey || dayKey < from || dayKey > to) continue;

        ordersByStatus[order.status] += 1;

        if (order.status === "cancelled") continue;

        const goodsRevenue = Math.max(0, order.subtotalMinor - order.discountMinor);
        totalRevenueMinor += goodsRevenue;
        totalOrderCount += 1;

        const bucket = dayBuckets.get(dayKey);
        if (bucket) {
          bucket.revenueMinor += goodsRevenue;
          bucket.orderCount += 1;
        }

        const orderCreatedMs = Date.parse(order.createdAt) || 0;
        for (const item of order.items) {
          const existing = variantStats.get(item.variantId);
          if (existing) {
            existing.quantity += item.quantity;
            existing.revenueMinor += item.lineTotalMinor;
            if (orderCreatedMs >= existing.latestOrderCreatedAt) {
              existing.productName = item.productName;
              existing.sku = item.sku;
              existing.options = { ...item.options };
              existing.latestOrderCreatedAt = orderCreatedMs;
            }
          } else {
            variantStats.set(item.variantId, {
              variantId: item.variantId,
              productName: item.productName,
              sku: item.sku,
              options: { ...item.options },
              quantity: item.quantity,
              revenueMinor: item.lineTotalMinor,
              latestOrderCreatedAt: orderCreatedMs,
            });
          }
        }
      }

      let newCustomers = 0;
      for (const customer of state.customers) {
        const dayKey = isoToDayKey(customer.createdAt, timeZone);
        if (dayKey && dayKey >= from && dayKey <= to) {
          newCustomers += 1;
        }
      }

      const topVariants: CommerceTopVariantDto[] = [...variantStats.values()]
        .sort((a, b) => {
          if (b.revenueMinor !== a.revenueMinor) return b.revenueMinor - a.revenueMinor;
          if (b.quantity !== a.quantity) return b.quantity - a.quantity;
          return a.variantId.localeCompare(b.variantId);
        })
        .slice(0, 10)
        .map(({ variantId, productName, sku, options, quantity, revenueMinor }) => ({
          variantId,
          productName,
          sku,
          options,
          quantity,
          revenueMinor,
        }));

      let lowStockCount = 0;
      for (const product of state.products) {
        if (product.status !== "active") continue;
        for (const variant of product.variants) {
          if (variant.status !== "active") continue;
          if (variant.stockOnHand <= variant.lowStockThreshold) {
            lowStockCount += 1;
          }
        }
      }

      const body: CommerceAnalyticsDto = {
        revenueByDay: dates.map((d) => dayBuckets.get(d)!),
        ordersByStatus,
        totals: {
          revenueMinor: totalRevenueMinor,
          orderCount: totalOrderCount,
          averageOrderMinor:
            totalOrderCount === 0 ? 0 : Math.round(totalRevenueMinor / totalOrderCount),
          newCustomers,
        },
        topVariants,
        lowStockCount,
      };

      return HttpResponse.json(body);
    }
  ),
];
