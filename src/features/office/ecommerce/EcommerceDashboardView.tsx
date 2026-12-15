"use client";

import React, { useState } from "react";
import {
  useCommerceCustomers,
  useEcommerceOrders,
  useEcommerceProducts,
  useEcommerceStockMovements,
  useOfficeConfig,
  useCommerceOfficeSettings,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Grid,
  PageHeader,
  Stack,
  StatCard,
} from "@/components/ui";
import type { EcommerceOrderDto } from "@/contracts";
import { formatMoney, formatMoneyOrNeutral } from "@/lib/money";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  computeRevenueSummary,
  formatIsoDate,
  formatIsoDateTime,
  getAvailableUnits,
} from "./ecommerce-helpers";
import { EcommercePageSkeleton, OrderStatusBadge, ProductThumb } from "./ecommerce-ui";
import { OrderDetailsModal } from "./modals/OrderModals";
import styles from "./ecommerce.module.css";
import { useTerms } from "@/lib/terms";

export function EcommerceDashboardView({
  tenantId,
  officeId,
}: {
  tenantId: string;
  officeId: string;
}) {
  const terms = useTerms();
  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const configQuery = useOfficeConfig(officeId);
  const productsQuery = useEcommerceProducts(officeId, { lifecycleStatus: "active", pageSize: 100 });
  const ordersQuery = useEcommerceOrders(officeId, { pageSize: 100 });
  const customersQuery = useCommerceCustomers(tenantId, officeId, {
    status: "active",
    pageSize: 1,
  });
  const movementsQuery = useEcommerceStockMovements(officeId, { pageSize: 10 });

  const [selectedOrder, setSelectedOrder] = useState<EcommerceOrderDto | null>(null);

  const isPending =
    productsQuery.isPending ||
    ordersQuery.isPending ||
    customersQuery.isPending;

  const firstError =
    productsQuery.error ??
    ordersQuery.error ??
    customersQuery.error ??
    movementsQuery.error;

  if (isPending) return <EcommercePageSkeleton />;
  if (firstError) {
    return (
      <Stack gap="4">
        <PageHeader title="Dashboard" />
        <OfficeQueryErrorAlert
          error={firstError}
          title="Could not load dashboard"
          onRetry={() => {
            void productsQuery.refetch();
            void ordersQuery.refetch();
            void customersQuery.refetch();
            void movementsQuery.refetch();
          }}
        />
      </Stack>
    );
  }

  const products = productsQuery.data?.items ?? [];
  const orders = ordersQuery.data?.items ?? [];
  const currency = settingsQuery.data?.currency ?? orders[0]?.currency ?? null;
  const totalCustomers = customersQuery.data?.meta.totalItems ?? 0;
  const movements = movementsQuery.data?.items ?? [];
  const productById = new Map(products.map((p) => [p.id, p]));

  const totalStock = products.reduce((sum, p) => sum + p.stock, 0);
  const lowStock = products.filter((p) => getAvailableUnits(p) <= p.minimum);
  const recentOrders = orders.slice(0, 5);
  const { totalRevenueMinor, buckets } = computeRevenueSummary(orders);

  return (
    <Stack gap="5">
      <PageHeader title="Dashboard" />

      {settingsQuery.isError ? (
        <Alert
          variant="warning"
          title={`${terms.Office} currency unavailable`}
          description={`Could not load ${terms.office} currency settings. Revenue is shown using order currency or neutral formatting.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => void settingsQuery.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      <Grid columns={{ base: 2, lg: 4 }} gap="4">
        <StatCard label="Total products" value={String(products.length)} />
        <StatCard label="Total stock" value={String(totalStock)} />
        <StatCard label="Total customers" value={String(totalCustomers)} />
        <StatCard label="Total orders" value={String(orders.length)} />
      </Grid>

      <Grid columns={{ base: 1, lg: 2 }} gap="4">
        <Card>
          <CardHeader>
            <Stack direction="horizontal" justify="between" align="center">
              <CardTitle>Sales overview</CardTitle>
              <strong>{formatMoneyOrNeutral(totalRevenueMinor, currency)}</strong>
            </Stack>
          </CardHeader>
          <CardContent>
            {buckets.length ? (
              <div className={styles.barChart}>
                {buckets.map((bucket) => (
                  <div key={bucket.label} className={styles.barCol}>
                    <div
                      className={styles.barFill}
                      style={{ "--local-bar-height": `${bucket.pct}%` }}
                      title={`${bucket.label}: ${formatMoneyOrNeutral(bucket.totalMinor, currency)}`}
                    />
                    <span className={styles.metaText}>{bucket.label}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No fulfilled sales yet"
                description="Shipped and delivered orders will chart revenue here."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {recentOrders.length ? (
              <Stack gap="0">
                {recentOrders.map((order) => (
                  <div key={order.id} className={styles.dashboardRow}>
                    <div className={styles.dashboardRowText}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedOrder(order)}
                      >
                        {order.orderCode} — {order.customerName}
                      </Button>
                      <span className={styles.metaText}>
                        {formatIsoDate(order.createdAt)} ·{" "}
                        {formatMoney(order.totalMinor, order.currency)}
                      </span>
                    </div>
                    <OrderStatusBadge status={order.status} />
                  </div>
                ))}
              </Stack>
            ) : (
              <EmptyState
                title="No orders yet"
                description="Customer orders will appear here."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Low stock products</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStock.length ? (
              <Stack gap="0">
                {lowStock.map((product) => (
                  <div key={product.id} className={styles.dashboardRow}>
                    <div className={styles.dashboardRowLead}>
                      <ProductThumb product={product} />
                      <div className={styles.dashboardRowText}>
                        <strong>{product.name}</strong>
                        <span className={styles.metaText}>Minimum {product.minimum}</span>
                      </div>
                    </div>
                    <Badge variant={getAvailableUnits(product) <= 0 ? "danger" : "warning"}>
                      {product.stock} in stock
                    </Badge>
                  </div>
                ))}
              </Stack>
            ) : (
              <EmptyState
                title="Stock levels are healthy"
                description="No products are currently at or below their minimum threshold."
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent updates</CardTitle>
          </CardHeader>
          <CardContent>
            {movements.length ? (
              <Stack gap="0">
                {movements.slice(0, 5).map((entry) => {
                  const product = productById.get(entry.productId);
                  return (
                    <div key={entry.id} className={styles.dashboardRow}>
                      <div className={styles.dashboardRowLead}>
                        {product ? <ProductThumb product={product} /> : null}
                        <div className={styles.dashboardRowText}>
                          <strong>{entry.productName}</strong>
                          <span className={styles.metaText}>
                            {entry.reason} · {formatIsoDateTime(entry.createdAt)}
                          </span>
                        </div>
                      </div>
                      <Badge variant={entry.change >= 0 ? "success" : "warning"}>
                        {entry.change > 0 ? `+${entry.change}` : String(entry.change)}
                      </Badge>
                    </div>
                  );
                })}
              </Stack>
            ) : (
              <EmptyState
                title="No recent stock movements"
                description="Inventory adjustments and order fulfillments will appear here."
              />
            )}
          </CardContent>
        </Card>
      </Grid>

      <OrderDetailsModal
        key={selectedOrder?.id ?? "none"}
        open={Boolean(selectedOrder)}
        officeId={officeId}
        order={selectedOrder}
        pageFields={configQuery.data?.pages.orders ?? []}
        onClose={() => setSelectedOrder(null)}
      />
    </Stack>
  );
}
