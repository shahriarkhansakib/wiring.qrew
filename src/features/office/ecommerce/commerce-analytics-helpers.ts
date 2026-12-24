import type {
  CommerceAnalyticsDto,
  CommerceRevenueByDayDto,
  OrderStatus,
  TodayOrdersByStatusDto,
} from "@/contracts";
import { DEFAULT_SUMMARY_TIMEZONE } from "@/contracts";
import { formatMoney } from "@/lib/money";

export type AnalyticsRangePreset = "7d" | "30d" | "90d" | "custom";

export interface AnalyticsDateRange {
  readonly from: string;
  readonly to: string;
}

export const ANALYTICS_MAX_DAYS = 366;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const ANALYTICS_PRESET_OPTIONS: ReadonlyArray<{
  readonly id: AnalyticsRangePreset;
  readonly label: string;
}> = [
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "90d", label: "90 days" },
  { id: "custom", label: "Custom" },
];

export const ANALYTICS_STATUS_ORDER: readonly OrderStatus[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
];

export const ANALYTICS_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  pending: "Pending",
  confirmed: "Confirmed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

/** Returns today's `YYYY-MM-DD` calendar date in `Asia/Dhaka` (or `timeZone`). */
export function getTodayInDhaka(now: Date = new Date(), timeZone = DEFAULT_SUMMARY_TIMEZONE): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function parseUtcDateMs(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function addCalendarDays(isoDate: string, deltaDays: number): string {
  const next = new Date(parseUtcDateMs(isoDate) + deltaDays * MS_PER_DAY);
  return next.toISOString().slice(0, 10);
}

export function countInclusiveDays(from: string, to: string): number {
  return Math.floor((parseUtcDateMs(to) - parseUtcDateMs(from)) / MS_PER_DAY) + 1;
}

export function buildPresetDateRange(
  preset: Exclude<AnalyticsRangePreset, "custom">,
  now: Date = new Date()
): AnalyticsDateRange {
  const to = getTodayInDhaka(now);
  const days = preset === "7d" ? 7 : preset === "90d" ? 90 : 30;
  return {
    from: addCalendarDays(to, -(days - 1)),
    to,
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Validates a custom date range before querying the analytics endpoint. */
export function validateAnalyticsDateRange(from: string, to: string): string | null {
  if (!ISO_DATE_RE.test(from) || !ISO_DATE_RE.test(to)) {
    return "Select both a valid start and end date.";
  }
  if (from > to) {
    return "Start date must be on or before end date.";
  }
  const span = countInclusiveDays(from, to);
  if (span > ANALYTICS_MAX_DAYS) {
    return `Date range cannot exceed ${ANALYTICS_MAX_DAYS} days.`;
  }
  return null;
}

export function formatAnalyticsMoney(minor: number, currency: string | null): string {
  if (currency) {
    return formatMoney(minor, currency);
  }
  return (minor / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatShortCalendarDate(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

export interface RevenueChartBar {
  readonly date: string;
  readonly shortDate: string;
  readonly revenueMinor: number;
  readonly orderCount: number;
  readonly heightPct: number;
  readonly showTick: boolean;
}

export function buildRevenueChartBars(
  series: readonly CommerceRevenueByDayDto[]
): RevenueChartBar[] {
  const maxRevenue = series.reduce((max, d) => Math.max(max, d.revenueMinor), 0);
  const total = series.length;
  const tickStep = total <= 10 ? 1 : total <= 31 ? 5 : total <= 95 ? 14 : 30;

  return series.map((point, index) => {
    const heightPct =
      maxRevenue === 0
        ? 0
        : point.revenueMinor === 0
          ? 0
          : Math.max(4, Math.round((point.revenueMinor / maxRevenue) * 100));
    const isEdge = index === 0 || index === total - 1;
    const showTick = isEdge || index % tickStep === 0;
    return {
      date: point.date,
      shortDate: formatShortCalendarDate(point.date),
      revenueMinor: point.revenueMinor,
      orderCount: point.orderCount,
      heightPct,
      showTick,
    };
  });
}

export interface StatusBreakdownSegment {
  readonly status: OrderStatus;
  readonly label: string;
  readonly count: number;
  readonly percent: number;
}

export function buildStatusBreakdown(
  ordersByStatus: TodayOrdersByStatusDto
): { readonly totalAllStatuses: number; readonly segments: readonly StatusBreakdownSegment[] } {
  const totalAllStatuses = ANALYTICS_STATUS_ORDER.reduce(
    (sum, status) => sum + ordersByStatus[status],
    0
  );
  const segments = ANALYTICS_STATUS_ORDER.map((status) => {
    const count = ordersByStatus[status];
    const percent =
      totalAllStatuses === 0 ? 0 : Math.round((count / totalAllStatuses) * 1000) / 10;
    return {
      status,
      label: ANALYTICS_STATUS_LABELS[status],
      count,
      percent,
    };
  });
  return { totalAllStatuses, segments };
}

export function isAnalyticsRangeEmpty(analytics: CommerceAnalyticsDto): boolean {
  const totalStatusOrders = ANALYTICS_STATUS_ORDER.reduce(
    (sum, status) => sum + analytics.ordersByStatus[status],
    0
  );
  return (
    analytics.totals.orderCount === 0 &&
    analytics.totals.newCustomers === 0 &&
    totalStatusOrders === 0
  );
}
