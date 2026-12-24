"use client";

import React from "react";
import Link from "next/link";
import { isApiError, useOfficeSummary } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { Alert, Button, Grid, QrewIcon, Section, Skeleton, Stack, StatCard } from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { formatTodayInTimeZone } from "@/lib/summary-format";
import { useTerms } from "@/lib/terms";
import type { OfficeDashboardViewProps } from "./OfficeDashboardView";
import styles from "./OfficeDashboardView.module.css";

/** Today's orders and stock alerts. Render it only for someone who can read orders or stock. */
export function OfficeShopSummary({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
}: OfficeDashboardViewProps) {
  const t = useTerms();
  const scope = { type: "office" as const, tenantId, officeId };
  const canReadOrders = useCan("office.commerce.order.read", scope).allowed;
  const canReadStock = useCan("office.commerce.stock.read", scope).allowed;
  const summaryQuery = useOfficeSummary(tenantId, officeId);

  const ordersHref = routes.office(tenantSlug as TenantSlug, officeSlug as OfficeSlug, "orders");
  const inventoryHref = routes.office(
    tenantSlug as TenantSlug,
    officeSlug as OfficeSlug,
    "inventory"
  );

  if (summaryQuery.isPending) {
    return (
      <Stack gap="5" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading orders and stock…</span>
        <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton key={idx} height="104px" />
          ))}
        </Grid>
      </Stack>
    );
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    const err = summaryQuery.error;
    if (isApiError(err) && err.isForbidden) return null;
    return (
      <Alert
        variant="danger"
        title={`Unable to load ${t.office} summary`}
        description={isApiError(err) ? err.message : `Could not load ${t.office} summary.`}
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void summaryQuery.refetch()}
            loading={summaryQuery.isFetching}
          >
            Retry
          </Button>
        }
      />
    );
  }

  const summary = summaryQuery.data;
  const todayLabel = formatTodayInTimeZone(summary.timeZone);
  const showByStatus = canReadOrders && summary.todayOrdersByStatus !== undefined;
  const showPending = canReadOrders && summary.pendingOrders !== undefined;
  const showBySource = canReadOrders && summary.todayOrdersBySource !== undefined;
  const showLowStock = canReadStock && summary.lowStockVariantCount !== undefined;

  if (!showByStatus && !showPending && !showBySource && !showLowStock) return null;

  const todayTotal = showByStatus
    ? Object.values(summary.todayOrdersByStatus!).reduce((acc, n) => acc + n, 0)
    : 0;

  return (
    <Stack gap="5">
      <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
        {showByStatus ? (
          <Link href={ordersHref} className={styles.tileLink}>
            <StatCard
              label="Today's Orders"
              value={todayTotal}
              hint={`${todayLabel} (${summary.timeZone})`}
              icon={<QrewIcon name="check" size={16} />}
            />
          </Link>
        ) : null}

        {showPending ? (
          <Link href={`${ordersHref}?status=pending`} className={styles.tileLink}>
            <StatCard
              label="Pending Orders"
              value={summary.pendingOrders!}
              hint="Unconfirmed orders"
              icon={<QrewIcon name="activity" size={16} />}
            />
          </Link>
        ) : null}

        {showBySource ? (
          <Link href={`${ordersHref}?source=web`} className={styles.tileLink}>
            <StatCard
              label="Web Orders Today"
              value={summary.todayOrdersBySource!.web}
              hint={`Staff orders: ${summary.todayOrdersBySource!.admin}`}
              icon={<QrewIcon name="globe" size={16} />}
            />
          </Link>
        ) : null}

        {showLowStock ? (
          <Link href={inventoryHref} className={styles.tileLink}>
            <StatCard
              label="Low-Stock Variants"
              value={summary.lowStockVariantCount!}
              hint="At or below threshold"
              icon={<QrewIcon name="alert" size={16} />}
            />
          </Link>
        ) : null}
      </Grid>

      {showByStatus ? (
        <Section variant="surface" title={`Today's orders by status (${todayLabel})`}>
          <div className={styles.breakdownGrid}>
            {(
              Object.entries(summary.todayOrdersByStatus!) as [
                keyof NonNullable<typeof summary.todayOrdersByStatus>,
                number,
              ][]
            ).map(([status, count]) => (
              <Link
                key={status}
                href={`${ordersHref}?status=${status}`}
                className={styles.breakdownItem}
              >
                <span className={styles.breakdownLabel}>{status}</span>
                <span className={styles.breakdownValue}>{count}</span>
              </Link>
            ))}
          </div>
        </Section>
      ) : null}

      {showBySource ? (
        <Section variant="surface" title={`Web vs staff orders (${todayLabel})`}>
          <div className={styles.breakdownGrid}>
            <Link href={`${ordersHref}?source=web`} className={styles.breakdownItem}>
              <span className={styles.breakdownLabel}>Web orders</span>
              <span className={styles.breakdownValue}>{summary.todayOrdersBySource!.web}</span>
            </Link>
            <Link href={`${ordersHref}?source=admin`} className={styles.breakdownItem}>
              <span className={styles.breakdownLabel}>Staff orders</span>
              <span className={styles.breakdownValue}>{summary.todayOrdersBySource!.admin}</span>
            </Link>
          </div>
        </Section>
      ) : null}
    </Stack>
  );
}
