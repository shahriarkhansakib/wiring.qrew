"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { isApiError, useCommerceAnalytics, useCommerceOfficeSettings } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Button,
  DataTable,
  EmptyState,
  Grid,
  Input,
  PageHeader,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  StatCard,
  type DataTableColumn,
} from "@/components/ui";
import type { CommerceTopVariantDto } from "@/contracts";
import { DEFAULT_SUMMARY_TIMEZONE } from "@/contracts";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import {
  ANALYTICS_PRESET_OPTIONS,
  buildPresetDateRange,
  formatAnalyticsMoney,
  isAnalyticsRangeEmpty,
  validateAnalyticsDateRange,
  type AnalyticsRangePreset,
} from "./commerce-analytics-helpers";
import { formatVariantOptions } from "./commerce-stock-helpers";
import { OrdersByStatusBar, RevenueByDayChart } from "./EcommerceAnalyticsCharts";
import styles from "./EcommerceDashboardView.module.css";

export interface EcommerceDashboardViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  /** When embedded inside `OfficeDashboardView`, omit the top-level `PageHeader`. */
  readonly embedded?: boolean;
}

export function EcommerceDashboardView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  embedded = false,
}: EcommerceDashboardViewProps) {
  const t = useTerms();
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );
  const canReadOrders = useCan("office.commerce.order.read", scope).allowed;
  const canReadStock = useCan("office.commerce.stock.read", scope).allowed;
  const hasAnalyticsAccess = canReadOrders && canReadStock;

  const initialRange = useMemo(() => buildPresetDateRange("30d"), []);
  const [preset, setPreset] = useState<AnalyticsRangePreset>("30d");
  const [customFrom, setCustomFrom] = useState(initialRange.from);
  const [customTo, setCustomTo] = useState(initialRange.to);

  const activeRange = useMemo(() => {
    if (preset === "custom") {
      return { from: customFrom, to: customTo };
    }
    return buildPresetDateRange(preset);
  }, [preset, customFrom, customTo]);

  const rangeValidationError = useMemo(
    () => (preset === "custom" ? validateAnalyticsDateRange(customFrom, customTo) : null),
    [preset, customFrom, customTo]
  );

  const analyticsQuery = useCommerceAnalytics(
    tenantId,
    officeId,
    { from: activeRange.from, to: activeRange.to },
    { enabled: hasAnalyticsAccess && rangeValidationError === null }
  );
  const settingsQuery = useCommerceOfficeSettings(
    hasAnalyticsAccess ? tenantId : "",
    hasAnalyticsAccess ? officeId : ""
  );

  const currency = settingsQuery.data?.currency ?? null;
  const ordersHref = routes.office(tenantSlug as TenantSlug, officeSlug as OfficeSlug, "orders");
  const inventoryLowHref = `${routes.office(
    tenantSlug as TenantSlug,
    officeSlug as OfficeSlug,
    "inventory"
  )}?lowStock=1`;

  const topVariantColumns = useMemo<DataTableColumn<CommerceTopVariantDto>[]>(
    () => [
      {
        key: "productName",
        header: "Product",
        render: (row) => <strong>{row.productName}</strong>,
      },
      {
        key: "options",
        header: "Variant",
        render: (row) => formatVariantOptions(row.options),
      },
      {
        key: "sku",
        header: "SKU",
        render: (row) => <span className={styles.mono}>{row.sku}</span>,
      },
      {
        key: "quantity",
        header: "Qty sold",
        render: (row) => <span className={styles.numeric}>{row.quantity}</span>,
      },
      {
        key: "revenueMinor",
        header: "Line revenue",
        render: (row) => (
          <span className={styles.numeric}>{formatAnalyticsMoney(row.revenueMinor, currency)}</span>
        ),
      },
    ],
    [currency]
  );

  const handleSelectPreset = (next: AnalyticsRangePreset) => {
    setPreset(next);
    if (next !== "custom") {
      const range = buildPresetDateRange(next);
      setCustomFrom(range.from);
      setCustomTo(range.to);
    }
  };

  if (!hasAnalyticsAccess) {
    return (
      <Stack gap="5" className={styles.page}>
        {!embedded ? (
          <PageHeader
            title={`${t.Office} Dashboard`}
            description={`Daily commerce performance for this ${t.office}.`}
          />
        ) : null}
        <Alert
          variant="warning"
          title="Access restricted"
          description={`Your role needs both order and stock read permissions to view analytics for this ${t.office}.`}
        />
      </Stack>
    );
  }

  return (
    <Stack gap="5" className={styles.page}>
      {!embedded ? (
        <PageHeader
          title={`${t.Office} Dashboard`}
          description={`Booked revenue, orders, top variants, and live low-stock alerts (${activeRange.from} to ${activeRange.to}, ${DEFAULT_SUMMARY_TIMEZONE}).`}
        />
      ) : null}

      <div className={styles.rangeControls}>
        <div className={styles.presetGroup} role="group" aria-label="Analytics date range">
          {ANALYTICS_PRESET_OPTIONS.map((opt) => (
            <Button
              key={opt.id}
              variant={preset === opt.id ? "primary" : "secondary"}
              size="sm"
              aria-pressed={preset === opt.id}
              onClick={() => handleSelectPreset(opt.id)}
            >
              {opt.label}
            </Button>
          ))}
        </div>

        {preset === "custom" ? (
          <div className={styles.customRangeFields}>
            <div className={styles.dateField}>
              <Input
                type="date"
                label="From"
                size="sm"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
            </div>
            <div className={styles.dateField}>
              <Input
                type="date"
                label="To"
                size="sm"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </div>
          </div>
        ) : null}
      </div>

      {rangeValidationError ? (
        <Alert variant="warning" title="Invalid date range" description={rangeValidationError} />
      ) : null}

      {settingsQuery.isError ? (
        <Alert
          variant="info"
          title="Currency format unavailable"
          description={`Could not load ${t.office} currency settings; showing numeric minor-unit amounts.`}
        />
      ) : null}

      {rangeValidationError === null && analyticsQuery.isPending ? (
        <Stack gap="4" role="status" aria-live="polite" aria-busy="true">
          <span className="sr-only">Loading commerce analytics…</span>
          <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
            {[0, 1, 2, 3, 4].map((idx) => (
              <Skeleton key={idx} height="104px" />
            ))}
          </Grid>
          <Skeleton height="220px" />
          <Skeleton height="160px" />
          <Skeleton height="200px" />
        </Stack>
      ) : null}

      {rangeValidationError === null && analyticsQuery.isError ? (
        <Alert
          variant={isApiError(analyticsQuery.error) && analyticsQuery.error.isForbidden ? "warning" : "danger"}
          title={
            isApiError(analyticsQuery.error) && analyticsQuery.error.isForbidden
              ? "Access denied"
              : "Unable to load commerce analytics"
          }
          description={
            isApiError(analyticsQuery.error)
              ? analyticsQuery.error.message
              : "Could not load analytics for the selected date range."
          }
          action={
            isApiError(analyticsQuery.error) && analyticsQuery.error.isForbidden ? undefined : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void analyticsQuery.refetch()}
                loading={analyticsQuery.isFetching}
              >
                Retry
              </Button>
            )
          }
        />
      ) : null}

      {rangeValidationError === null && analyticsQuery.data ? (
        <>
          <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
            <StatCard
              label="Booked Revenue"
              value={formatAnalyticsMoney(analyticsQuery.data.totals.revenueMinor, currency)}
              hint="Goods only, excl. delivery & cancelled"
              icon={<QrewIcon name="dollar" size={16} />}
            />
            <Link href={ordersHref} className={styles.tileLink}>
              <StatCard
                label="Orders"
                value={analyticsQuery.data.totals.orderCount}
                hint="Non-cancelled orders in range"
                icon={<QrewIcon name="invoice" size={16} />}
              />
            </Link>
            <StatCard
              label="Average Order"
              value={formatAnalyticsMoney(analyticsQuery.data.totals.averageOrderMinor, currency)}
              hint="Per non-cancelled order"
              icon={<QrewIcon name="activity" size={16} />}
            />
            <StatCard
              label="New Customers"
              value={analyticsQuery.data.totals.newCustomers}
              hint="Created in range"
              icon={<QrewIcon name="users" size={16} />}
            />
            <Link href={inventoryLowHref} className={styles.tileLink}>
              <StatCard
                label="Low-Stock Variants"
                value={analyticsQuery.data.lowStockCount}
                hint="Live snapshot · view inventory"
                icon={<QrewIcon name="alert" size={16} />}
              />
            </Link>
          </Grid>

          {isAnalyticsRangeEmpty(analyticsQuery.data) ? (
            <EmptyState
              variant="card"
              icon="activity"
              title="No orders in this date range"
              description={`Orders and new customers recorded between ${activeRange.from} and ${activeRange.to} will appear here. Try a wider date range or create an order.`}
            />
          ) : null}

          <RevenueByDayChart series={analyticsQuery.data.revenueByDay} currency={currency} />

          <OrdersByStatusBar
            ordersByStatus={analyticsQuery.data.ordersByStatus}
            ordersHref={ordersHref}
          />

          <Section
            variant="surface"
            title="Top 10 variants"
            description="Ranked by line revenue (before order-level discounts), then quantity sold."
          >
            <DataTable
              columns={topVariantColumns}
              rows={analyticsQuery.data.topVariants}
              rowKey={(row) => row.variantId}
              emptyTitle="No variant sales in this range"
              emptyDescription="Top-performing variants appear here once non-cancelled orders exist in the selected range."
            />
          </Section>
        </>
      ) : null}
    </Stack>
  );
}
