import { HttpResponse, http } from "msw";
import {
  DEFAULT_SUMMARY_TIMEZONE,
  UuidV7Schema,
  type OfficeSummaryDto,
  type PlatformSummaryDto,
  type TenantDto,
  type TenantSummaryDto,
  type TodayOrdersBySourceDto,
  type TodayOrdersByStatusDto,
} from "@/contracts";
import { can } from "@/lib/access";
import { getCommerceOfficeState } from "../commerce-products-state";
import { getMockDb } from "../db";
import { errorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toIsoTimestamp } from "../mappers";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { buildAccessSnapshot } from "./access";

function formatDayKeyInTimeZone(date: Date, timeZone: string): string {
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

function isSameDayInTimeZone(iso: string, todayKey: string, timeZone: string): boolean {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return false;
  return formatDayKeyInTimeZone(parsed, timeZone) === todayKey;
}

export const summaryHandlers = [
  http.get("*/api/v1/platform/summary", () => {
    const db = getMockDb();
    const snapshot = buildAccessSnapshot(db);
    if (!can(snapshot, "platform:tenants:read", { type: "platform" }).allowed) {
      return errorResponse(403, "FORBIDDEN", "Platform tenant read permission is required.");
    }

    if (currentMockControls().empty) {
      const emptyBody: PlatformSummaryDto = {
        tenants: { total: 0, active: 0, suspended: 0 },
        officeCount: 0,
        recentTenants: [],
      };
      return HttpResponse.json(emptyBody);
    }

    const tenants = db.getTenants();
    const active = tenants.filter((t) => t.status === "Active").length;
    const suspended = tenants.filter((t) => t.status === "Suspended").length;
    const officeCount = db.data.offices.filter((o) => o.status.toLowerCase() === "active").length;

    const recentTenants: TenantDto[] = [...tenants]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, 5)
      .map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        status: t.status === "Suspended" ? "suspended" : "active",
        createdAt: toIsoTimestamp(t.createdAt),
      }));

    const body: PlatformSummaryDto = {
      tenants: {
        total: tenants.length,
        active,
        suspended,
      },
      officeCount,
      recentTenants,
    };
    return HttpResponse.json(body);
  }),

  http.get("*/api/v1/tenants/:tenantId/summary", ({ params }) => {
    const parsedId = UuidV7Schema.safeParse(params.tenantId);
    if (!parsedId.success) {
      return errorResponse(422, "VALIDATION_ERROR", "Invalid tenant id", [
        { field: "tenantId", message: "Expected a UUIDv7 tenant id" },
      ]);
    }

    const db = getMockDb();
    const tenantId = parsedId.data;
    const tenant = db.getTenantById(tenantId);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    const snapshot = buildAccessSnapshot(db);
    const tenantScope = { type: "tenant", tenantId } as const;
    const canReadOffices = can(snapshot, "office:list", tenantScope).allowed;
    const canReadMembers = can(snapshot, "tenant.member.read", tenantScope).allowed;

    const activeOffices = db
      .getOfficesByTenant(tenantId)
      .filter((o) => o.status.toLowerCase() === "active");
    const allowedOrderOffices = activeOffices.filter(
      (o) => can(snapshot, "office.commerce.order.read", { type: "office", tenantId, officeId: o.id }).allowed
    );
    const canReadOrders = allowedOrderOffices.length > 0;

    const timeZone = DEFAULT_SUMMARY_TIMEZONE;
    if (currentMockControls().empty) {
      const emptyBody: TenantSummaryDto = {
        timeZone,
        ...(canReadOffices ? { officeCount: 0 } : {}),
        ...(canReadMembers ? { memberCount: 0, pendingInvitations: 0 } : {}),
        ...(canReadOrders ? { todayOrders: 0 } : {}),
      };
      return HttpResponse.json(emptyBody);
    }

    const memberCount = db.data.tenantMembers.filter(
      (m) => m.tenantId === tenantId && m.status === "Active"
    ).length;
    const pendingInvitations = 0;

    let todayOrders = 0;
    if (canReadOrders) {
      const todayKey = formatDayKeyInTimeZone(new Date(), timeZone);
      for (const office of allowedOrderOffices) {
        const state = getCommerceOfficeState(db, tenantId, office.id);
        for (const order of state.orders) {
          if (isSameDayInTimeZone(order.createdAt, todayKey, timeZone)) {
            todayOrders += 1;
          }
        }
      }
    }

    const body: TenantSummaryDto = {
      timeZone,
      ...(canReadOffices ? { officeCount: activeOffices.length } : {}),
      ...(canReadMembers ? { memberCount, pendingInvitations } : {}),
      ...(canReadOrders ? { todayOrders } : {}),
    };
    return HttpResponse.json(body);
  }),

  http.get("*/api/v1/tenants/:tenantId/offices/:officeId/summary", ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const snapshot = buildAccessSnapshot(db);
    const scope = { type: "office", tenantId, officeId } as const;

    const canReadOffice =
      can(snapshot, "office.settings.read", scope).allowed ||
      can(snapshot, "office.workspace.read", scope).allowed;
    const canReadOrders = can(snapshot, "office.commerce.order.read", scope).allowed;
    const canReadStock = can(snapshot, "office.commerce.stock.read", scope).allowed;

    if (!canReadOffice && !canReadOrders && !canReadStock) {
      return errorResponse(403, "FORBIDDEN", "Insufficient office permissions");
    }

    const timeZone = DEFAULT_SUMMARY_TIMEZONE;
    if (currentMockControls().empty) {
      const emptyBody: OfficeSummaryDto = {
        timeZone,
        ...(canReadOrders
          ? {
              todayOrdersByStatus: {
                pending: 0,
                confirmed: 0,
                shipped: 0,
                delivered: 0,
                cancelled: 0,
              },
              pendingOrders: 0,
              todayOrdersBySource: { web: 0, admin: 0 },
            }
          : {}),
        ...(canReadStock ? { lowStockVariantCount: 0 } : {}),
      };
      return HttpResponse.json(emptyBody);
    }

    const state = getCommerceOfficeState(db, tenantId, officeId);
    let todayOrdersByStatus: TodayOrdersByStatusDto | undefined;
    let pendingOrders: number | undefined;
    let todayOrdersBySource: TodayOrdersBySourceDto | undefined;

    if (canReadOrders) {
      const todayKey = formatDayKeyInTimeZone(new Date(), timeZone);
      const byStatus: TodayOrdersByStatusDto = {
        pending: 0,
        confirmed: 0,
        shipped: 0,
        delivered: 0,
        cancelled: 0,
      };
      const bySource: TodayOrdersBySourceDto = { web: 0, admin: 0 };
      let totalPending = 0;

      for (const order of state.orders) {
        if (order.status === "pending") totalPending += 1;
        if (isSameDayInTimeZone(order.createdAt, todayKey, timeZone)) {
          byStatus[order.status] += 1;
          if (order.source === "web") bySource.web += 1;
          else bySource.admin += 1;
        }
      }

      todayOrdersByStatus = byStatus;
      pendingOrders = totalPending;
      todayOrdersBySource = bySource;
    }

    let lowStockVariantCount: number | undefined;
    if (canReadStock) {
      let lowCount = 0;
      for (const product of state.products) {
        if (product.status !== "active") continue;
        for (const variant of product.variants) {
          if (variant.status !== "active") continue;
          if (variant.stockOnHand <= variant.lowStockThreshold) {
            lowCount += 1;
          }
        }
      }
      lowStockVariantCount = lowCount;
    }

    const body: OfficeSummaryDto = {
      timeZone,
      ...(canReadOrders
        ? { todayOrdersByStatus, pendingOrders, todayOrdersBySource }
        : {}),
      ...(lowStockVariantCount !== undefined ? { lowStockVariantCount } : {}),
    };
    return HttpResponse.json(body);
  }),
];
