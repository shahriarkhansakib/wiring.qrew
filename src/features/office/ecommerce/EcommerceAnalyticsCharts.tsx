"use client";

import React from "react";
import Link from "next/link";
import { Section, Stack } from "@/components/ui";
import type { CommerceRevenueByDayDto, OrderStatus, TodayOrdersByStatusDto } from "@/contracts";
import {
  buildRevenueChartBars,
  buildStatusBreakdown,
  formatAnalyticsMoney,
} from "./commerce-analytics-helpers";
import styles from "./EcommerceDashboardView.module.css";

const STATUS_STYLE_CLASS: Readonly<Record<OrderStatus, string>> = {
  pending: styles.statusPending,
  confirmed: styles.statusConfirmed,
  shipped: styles.statusShipped,
  delivered: styles.statusDelivered,
  cancelled: styles.statusCancelled,
};

export function RevenueByDayChart({
  series,
  currency,
}: {
  readonly series: readonly CommerceRevenueByDayDto[];
  readonly currency: string | null;
}) {
  const bars = buildRevenueChartBars(series);

  return (
    <Section
      variant="surface"
      title="Revenue by day"
      description="Daily goods-only booked revenue (excl. delivery fees and cancelled orders, Asia/Dhaka)."
    >
      <Stack gap="2">
        <div className={styles.chartScroll}>
          <div className={styles.barChart} role="img" aria-label={`Daily revenue across ${bars.length} day${bars.length === 1 ? "" : "s"}`}>
            {bars.map((bar) => {
              const titleText = `${bar.date}: ${formatAnalyticsMoney(bar.revenueMinor, currency)} (${bar.orderCount} ${bar.orderCount === 1 ? "order" : "orders"})`;
              return (
                <div key={bar.date} className={styles.barCol} title={titleText}>
                  <div className={styles.barTrack}>
                    <div
                      className={styles.barFill}
                      style={{ "--local-bar-height": `${bar.heightPct}%` }}
                    />
                  </div>
                  <span
                    className={`${styles.barTick} ${bar.showTick ? "" : styles.barTickHidden}`.trim()}
                    aria-hidden={!bar.showTick}
                  >
                    {bar.shortDate}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <span className={styles.chartCaption}>
          Hover any bar for that day&apos;s exact revenue and order count. Days with zero orders are
          included.
        </span>
      </Stack>
    </Section>
  );
}

export function OrdersByStatusBar({
  ordersByStatus,
  ordersHref,
}: {
  readonly ordersByStatus: TodayOrdersByStatusDto;
  readonly ordersHref: string;
}) {
  const { totalAllStatuses, segments } = buildStatusBreakdown(ordersByStatus);

  return (
    <Section
      variant="surface"
      title="Orders by status"
      description="All orders created in the selected range, including cancelled orders (which are excluded from revenue and total order count)."
    >
      <Stack gap="3">
        <div
          className={styles.statusBarTrack}
          role="img"
          aria-label={
            totalAllStatuses === 0
              ? "No orders in the selected range"
              : `${totalAllStatuses} total orders across statuses`
          }
        >
          {segments
            .filter((seg) => seg.count > 0)
            .map((seg) => (
              <div
                key={seg.status}
                className={`${styles.statusSegment} ${STATUS_STYLE_CLASS[seg.status]}`}
                style={{ "--local-segment-width": `${seg.percent}%` }}
                title={`${seg.label}: ${seg.count} (${seg.percent}%)`}
              />
            ))}
        </div>

        <div className={styles.statusGrid}>
          {segments.map((seg) => (
            <Link
              key={seg.status}
              href={`${ordersHref}?status=${seg.status}`}
              className={styles.statusCard}
            >
              <span className={styles.statusLabelWrap}>
                <span
                  className={`${styles.statusDot} ${STATUS_STYLE_CLASS[seg.status]}`}
                  aria-hidden="true"
                />
                <span className={styles.statusLabel}>{seg.label}</span>
              </span>
              <span className={styles.statusCount}>{seg.count}</span>
            </Link>
          ))}
        </div>
      </Stack>
    </Section>
  );
}
