"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { EmptyState } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import type { OfficeFieldConfig } from "@/lib/office-sections-config";
import { routes } from "@/lib/routes";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatProductPrice,
  ORDER_STATUSES,
  productAvailable,
  productStockStatus,
  PRODUCTS_PAGE_SIZE,
  reviewMetrics,
  type EcommerceOrder,
  type OrderStatus,
} from "./ecommerce-data";
import { formatCustomFieldValue } from "./DynamicFields";
import { useEcommerceModals } from "./EcommerceModals";
import {
  LayoutToggle,
  ProductRatingCell,
  ProductRowThumb,
  StatusPill,
  StockHistoryTable,
  StockStatusBadge,
} from "./EcommerceShared";
import { OfficeStaffsView, OfficeStandardRecordsView } from "./OfficeStaffAndStandardViews";
import { useEcommerceStore } from "./useEcommerceStore";

function salesDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function shiftSalesDate(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function buildSalesRangeData(days: number, orders: EcommerceOrder[], currencySymbol?: string) {
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const start = shiftSalesDate(end, 1 - days);
  const previousStart = shiftSalesDate(start, -days);
  const previousEnd = shiftSalesDate(start, -1);
  const completedOrders = orders.filter(
    (order) => order.status === "Shipped" || order.status === "Delivered"
  );
  const revenueBetween = (from: Date, to: Date) =>
    completedOrders
      .filter((order) => order.date >= salesDateKey(from) && order.date <= salesDateKey(to))
      .reduce((total, order) => total + order.total, 0);

  const granularity = days === 7 ? "daily" : days === 30 ? "weekly" : "monthly";
  const shortDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });
  const monthDate = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit" });
  const buckets: Array<{ label: string; value: number; tooltip: string }> = [];

  for (let cursor = start; cursor <= end; ) {
    let bucketEnd = cursor;
    if (granularity === "weekly") {
      bucketEnd = shiftSalesDate(cursor, 6);
    } else if (granularity === "monthly") {
      bucketEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    }
    if (bucketEnd > end) bucketEnd = end;

    const startKey = salesDateKey(cursor);
    const endKey = salesDateKey(bucketEnd);
    const value = revenueBetween(cursor, bucketEnd);
    const label =
      granularity === "daily"
        ? shortDate.format(cursor)
        : granularity === "weekly"
          ? `${shortDate.format(cursor)}–${shortDate.format(bucketEnd)}`
          : monthDate.format(cursor);
    const dateLabel =
      startKey === endKey ? formatDate(startKey) : `${formatDate(startKey)} – ${formatDate(endKey)}`;
    buckets.push({ label, value, tooltip: `${dateLabel}: ${formatMoney(value, currencySymbol)}` });
    cursor = shiftSalesDate(bucketEnd, 1);
  }

  return {
    granularity,
    startKey: salesDateKey(start),
    endKey: salesDateKey(end),
    total: revenueBetween(start, end),
    previousTotal: revenueBetween(previousStart, previousEnd),
    buckets,
  };
}

function SalesOverviewChart({
  data,
  currencyCode = "BDT",
}: {
  data: ReturnType<typeof buildSalesRangeData>;
  currencyCode?: string;
}) {
  const width = 760;
  const height = 250;
  const left = 66;
  const right = 12;
  const top = 12;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(...data.buckets.map((bucket) => bucket.value), 0);
  const rawStep = Math.max(maxValue, 1000) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = Math.ceil(rawStep / magnitude) * magnitude;
  const axisMax = step * 4;
  const formatAxisValue = (value: number) =>
    `${currencyCode} ${new Intl.NumberFormat("en", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value)}`;
  const slotWidth = plotWidth / Math.max(data.buckets.length, 1);

  return (
    <div className="ec-sales-chart-wrap">
      <svg
        className="ec-sales-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${data.granularity} sales revenue from ${formatDate(data.startKey)} to ${formatDate(data.endKey)}`}
      >
        {Array.from({ length: 5 }, (_, index) => {
          const value = (axisMax * (4 - index)) / 4;
          const y = top + (plotHeight * index) / 4;
          return (
            <g key={index}>
              <line x1={left} y1={y} x2={width - right} y2={y} className="ec-sales-gridline" />
              <text x={left - 10} y={y + 4} textAnchor="end" className="ec-sales-y-label">
                {formatAxisValue(value)}
              </text>
            </g>
          );
        })}
        {data.buckets.map((bucket, index) => {
          const barWidth = Math.min(42, slotWidth * 0.56);
          const barHeight = (plotHeight * bucket.value) / axisMax;
          const x = left + index * slotWidth + (slotWidth - barWidth) / 2;
          const y = top + plotHeight - barHeight;
          const hitX = left + index * slotWidth;
          return (
            <g key={`${bucket.label}_${index}`} className="ec-sales-column">
              <title>{bucket.tooltip}</title>
              <rect className="ec-sales-bar" x={x} y={y} width={barWidth} height={barHeight} rx={6} />
              <rect className="ec-sales-hit-area" x={hitX} y={top} width={slotWidth} height={plotHeight} />
              <text
                x={left + (index + 0.5) * slotWidth}
                y={height - 10}
                textAnchor="middle"
                className="ec-sales-x-label"
              >
                {bucket.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function EcommerceDashboardView({
  officeId,
  officeName,
}: {
  officeId: string;
  officeName: string;
}) {
  const { state } = useEcommerceStore();
  const { store } = useQrewStore();
  const { openOrderDetails } = useEcommerceModals(officeId);
  const { tenantSlug, officeSlug } = store.getOfficeRouteSlugs(officeId);

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const currencySymbol = wsConfig.currencySymbol;
  const currencyCode = wsConfig.currencyCode;
  const page = wsConfig.pages.dashboard;
  const customersPage = wsConfig.pages.customers;
  const ordersPage = wsConfig.pages.orders;
  const inventoryPage = wsConfig.pages.inventory;
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(page.defaultRangeDays || 30);

  const widget = (id: string) => page.widgets.find((w) => w.id === id);
  const kpiProducts = widget("kpi_products");
  const kpiStock = widget("kpi_stock");
  const kpiCustomers = widget("kpi_customers");
  const kpiOrders = widget("kpi_orders");
  const panelSales = widget("panel_sales");
  const panelRecentOrders = widget("panel_recent_orders");
  const panelLowStock = widget("panel_low_stock");
  const panelRecentUpdates = widget("panel_recent_updates");

  const listedProducts = state.products.filter((p) => !p.archived);
  const listedCustomers = state.customers.filter((c) => !c.archived);
  const lowStock = listedProducts.filter((p) => p.stock <= p.minimum);
  const recentOrders = useMemo(
    () => state.orders.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
    [state.orders]
  );
  const salesData = buildSalesRangeData(rangeDays, state.orders, currencySymbol);
  const salesChange =
    salesData.previousTotal > 0
      ? ((salesData.total - salesData.previousTotal) / salesData.previousTotal) * 100
      : null;
  const updates = useMemo(
    () =>
      state.stockHistory
        .slice()
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 4),
    [state.stockHistory]
  );

  const anyKpiVisible =
    kpiProducts?.enabled !== false ||
    kpiStock?.enabled !== false ||
    kpiCustomers?.enabled !== false ||
    kpiOrders?.enabled !== false;

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          <p className="ec-page-description">
            {officeName}
            {page.description ? ` · ${page.description}` : ""}
          </p>
        </div>
      </header>

      {anyKpiVisible ? (
        <section className="ec-summary-grid" aria-label="E-commerce summary">
          {kpiProducts?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiProducts?.label || "Total products"}</span>
              <strong>{listedProducts.length}</strong>
            </article>
          ) : null}
          {kpiStock?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiStock?.label || "Total stock"}</span>
              <strong>{listedProducts.reduce((sum, product) => sum + product.stock, 0)}</strong>
            </article>
          ) : null}
          {kpiCustomers?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiCustomers?.label || `Total ${customersPage.pluralName.toLowerCase()}`}</span>
              <strong>{listedCustomers.length}</strong>
            </article>
          ) : null}
          {kpiOrders?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiOrders?.label || `Total ${ordersPage.pluralName.toLowerCase()}`}</span>
              <strong>{state.orders.length}</strong>
            </article>
          ) : null}
        </section>
      ) : null}

      <div className="ec-dashboard-grid">
        {panelSales?.enabled !== false ? (
          <section className="ec-panel">
            <div className="ec-panel-header ec-sales-header">
              <div>
                <h2>{panelSales?.label || "Sales overview"}</h2>
                <p>
                  {panelSales?.description || "Demo revenue from shipped and delivered orders"} ·{" "}
                  {salesData.granularity}
                </p>
              </div>
              <div className="ec-sales-controls">
                <div className="ec-sales-summary">
                  <span>Total revenue</span>
                  <strong>{formatMoney(salesData.total, currencySymbol)}</strong>
                  {salesChange === null ? (
                    <span className="ec-sales-trend is-neutral">No previous-period sales</span>
                  ) : (
                    <span
                      className={`ec-sales-trend ${salesChange > 0 ? "is-up" : salesChange < 0 ? "is-down" : "is-neutral"}`}
                      aria-label={`Revenue ${salesChange > 0 ? "increased" : salesChange < 0 ? "decreased" : "was unchanged"} by ${Math.abs(salesChange).toFixed(1)}% compared to the previous period`}
                    >
                      <span aria-hidden="true">
                        {salesChange > 0 ? "↑" : salesChange < 0 ? "↓" : "→"}
                      </span>
                      {Math.abs(salesChange).toFixed(1)}% vs previous
                    </span>
                  )}
                </div>
                {page.actions.showDateRangeFilter !== false ? (
                  <label className="ec-sales-period">
                    <select
                      className="form-select"
                      aria-label="Sales date range"
                      value={rangeDays}
                      onChange={(e) => {
                        const next = Number(e.target.value);
                        if (next === 7 || next === 30 || next === 90) setRangeDays(next);
                      }}
                    >
                      <option value={7}>Last 7 Days</option>
                      <option value={30}>Last 30 Days</option>
                      <option value={90}>Last 90 Days</option>
                    </select>
                  </label>
                ) : null}
              </div>
            </div>
            <SalesOverviewChart data={salesData} currencyCode={currencyCode} />
          </section>
        ) : null}

        {panelRecentOrders?.enabled !== false ? (
          <section className="ec-panel">
            <div className="ec-panel-header">
              <div>
                <h2>{panelRecentOrders?.label || `Recent ${ordersPage.pluralName}`}</h2>
                <p>
                  {panelRecentOrders?.description ||
                    `Latest ${customersPage.singularName.toLowerCase()} orders`}
                </p>
              </div>
              {page.actions.showViewAllLinks !== false && ordersPage.enabled ? (
                <Link
                  className="btn btn-secondary btn-sm"
                  href={routes.office(tenantSlug, officeSlug, "orders")}
                >
                  View All
                </Link>
              ) : null}
            </div>
            <div className="ec-recent-list">
              {recentOrders.map((order) => (
                <button
                  key={order.id}
                  type="button"
                  className="ec-recent-row"
                  aria-label={`View details for order ${order.id}, ${order.customer}, placed ${formatDate(order.date)}, ${formatMoney(order.total, wsConfig.currencySymbol)}, ${order.status}`}
                  onClick={() => openOrderDetails(order.id)}
                >
                  <span className="ec-recent-field ec-recent-id">
                    <span className="ec-recent-field-label">{ordersPage.singularName} ID</span>
                    <strong>{order.id}</strong>
                  </span>
                  <span className="ec-recent-field ec-recent-customer">
                    <span className="ec-recent-field-label">{customersPage.singularName}</span>
                    <span>{order.customer}</span>
                  </span>
                  <time className="ec-recent-field ec-recent-date" dateTime={order.date}>
                    <span className="ec-recent-field-label">Order date</span>
                    <span>{formatDate(order.date)}</span>
                  </time>
                  <span className="ec-recent-field ec-recent-amount">
                    <span className="ec-recent-field-label">Amount</span>
                    <strong>{formatMoney(order.total, wsConfig.currencySymbol)}</strong>
                  </span>
                  <StatusPill status={order.status} />
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {panelLowStock?.enabled !== false ? (
          <section className="ec-panel">
            <div className="ec-panel-header">
              <div>
                <h2>{panelLowStock?.label || "Low stock products"}</h2>
                <p>{panelLowStock?.description || "At or below minimum stock level"}</p>
              </div>
              {page.actions.showViewAllLinks !== false && inventoryPage.enabled ? (
                <Link
                  className="btn btn-secondary btn-sm"
                  href={routes.office(tenantSlug, officeSlug, "inventory")}
                >
                  {inventoryPage.sidebarLabel}
                </Link>
              ) : null}
            </div>
            <div className="ec-update-list">
              {lowStock.length ? (
                lowStock.map((product) => (
                  <div key={product.id} className="ec-update-row">
                    <div className="ec-update-item">
                      <ProductRowThumb product={product} />
                      <div className="ec-update-copy">
                        <strong>{product.name}</strong>
                        <span>Minimum {product.minimum}</span>
                      </div>
                    </div>
                    <span className={product.stock <= 0 ? "ec-stock-out" : "ec-stock-low"}>
                      {product.stock} in stock
                    </span>
                  </div>
                ))
              ) : (
                <div className="ec-review-empty">
                  <strong>Stock levels are healthy</strong>
                  <span>No products are currently low.</span>
                </div>
              )}
            </div>
          </section>
        ) : null}

        {panelRecentUpdates?.enabled !== false ? (
          <section className="ec-panel ec-dashboard-updates">
            <div className="ec-panel-header">
              <div>
                <h2>{panelRecentUpdates?.label || "Recent updates"}</h2>
                <p>{panelRecentUpdates?.description || "Latest inventory movements"}</p>
              </div>
              {page.actions.showViewAllLinks !== false && inventoryPage.enabled ? (
                <Link
                  className="btn btn-secondary btn-sm"
                  href={routes.office(tenantSlug, officeSlug, "inventory")}
                >
                  View history
                </Link>
              ) : null}
            </div>
            <div className="ec-update-list">
              {updates.map((entry, idx) => {
                const product = state.products.find((item) => item.id === entry.productId);
                return (
                  <div key={entry.id || `${entry.productId}_${idx}`} className="ec-update-row">
                    <div className="ec-update-item">
                      {product ? (
                        <ProductRowThumb product={product} />
                      ) : (
                        <span className="ec-product-row-placeholder" aria-hidden="true">
                          <QrewIcon name="camera" size={16} />
                        </span>
                      )}
                      <div className="ec-update-copy">
                        <strong>{product ? product.name : "Archived product"}</strong>
                        <span>
                          {entry.type} · {formatDateTime(entry.date)}
                        </span>
                      </div>
                    </div>
                    <span className={entry.change >= 0 ? "ec-stock-ok" : "ec-stock-low"}>
                      {entry.change > 0 ? "+" : ""}
                      {entry.change}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}

function EcommerceOrdersView({ officeId }: { officeId: string }) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { showToast } = useUiFeedback();
  const { openOrderDetails, openCreateOrder } = useEcommerceModals(officeId);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const page = wsConfig.pages.orders;
  const orderStatuses = page.lists.orderStatuses?.length
    ? page.lists.orderStatuses
    : [...ORDER_STATUSES];
  const visibleFields = page.fields.filter((f) => f.showInTable);
  const showCountWidget = page.widgets.find((w) => w.id === "show_order_count");
  const canUpdateStatus = page.actions.updateStatus !== false;
  const canView = page.actions.view !== false;

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.orders.filter((order) => {
      if (statusFilter && order.status !== statusFilter) return false;
      if (q) {
        const hay = [order.id, order.customer, order.email, order.status].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.orders, search, statusFilter]);

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          {page.description ? <p className="ec-page-description">{page.description}</p> : null}
        </div>
        {page.actions.add !== false ? (
          <div className="page-actions">
            <button type="button" className="btn btn-primary" onClick={openCreateOrder}>
              <QrewIcon name="plus" /> Add {page.singularName}
            </button>
          </div>
        ) : null}
      </header>

      {(page.actions.showSearch || page.actions.showStatusFilter) ? (
        <div className="ec-table-toolbar">
          {page.actions.showSearch ? (
            <label className="form-group">
              <span className="form-label">Search {page.pluralName.toLowerCase()}</span>
              <input
                className="form-input"
                type="search"
                placeholder="Order ID, name or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          ) : null}
          {page.actions.showStatusFilter ? (
            <label className="form-group">
              <span className="form-label">Status</span>
              <select
                className="form-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                {orderStatuses.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      <section className="ec-panel ec-orders-panel">
        <div className="ec-orders-heading">
          <span>Recent {page.pluralName.toLowerCase()}</span>
          {showCountWidget?.enabled !== false ? (
            <span>
              {filteredOrders.length} {page.pluralName.toLowerCase()}
            </span>
          ) : null}
        </div>
        <div className="ec-order-list">
          {filteredOrders.map((order) => (
            <article key={order.id} className="ec-order-card">
              {visibleFields.map((field) => {
                if (field.key === "id") {
                  return (
                    <div key={field.key} className="ec-order-field ec-order-id">
                      <span className="ec-field-label">{field.label}</span>
                      <strong>{order.id}</strong>
                    </div>
                  );
                }
                if (field.key === "customer") {
                  return (
                    <div key={field.key} className="ec-order-field">
                      <span className="ec-field-label">{field.label}</span>
                      {canView ? (
                        <button
                          type="button"
                          className="ec-order-customer"
                          aria-label={`View details for order ${order.id}, ${order.customer}`}
                          onClick={() => openOrderDetails(order.id)}
                        >
                          {order.customer}
                        </button>
                      ) : (
                        <span>{order.customer}</span>
                      )}
                    </div>
                  );
                }
                if (field.key === "date") {
                  return (
                    <div key={field.key} className="ec-order-field">
                      <span className="ec-field-label">{field.label}</span>
                      <span>{formatDate(order.date)}</span>
                    </div>
                  );
                }
                if (field.key === "items") {
                  return (
                    <div key={field.key} className="ec-order-field ec-order-products">
                      <span className="ec-field-label">{field.label}</span>
                      <span>
                        {order.items.map((item, idx) => (
                          <React.Fragment key={`${item.product}_${idx}`}>
                            {idx > 0 ? <br /> : null}
                            {item.product} × {item.quantity}
                          </React.Fragment>
                        ))}
                      </span>
                    </div>
                  );
                }
                if (field.key === "total") {
                  return (
                    <div key={field.key} className="ec-order-field">
                      <span className="ec-field-label">{field.label}</span>
                      <strong>{formatMoney(order.total, wsConfig.currencySymbol)}</strong>
                    </div>
                  );
                }
                if (field.key === "paymentStatus") {
                  return (
                    <div key={field.key} className="ec-order-field">
                      <span className="ec-field-label">{field.label}</span>
                      <StatusPill status={order.paymentStatus} />
                    </div>
                  );
                }
                if (field.key === "status") {
                  return (
                    <div key={field.key} className="ec-order-field ec-order-status">
                      <span className="ec-field-label">{field.label}</span>
                      <select
                        className="ec-status-select"
                        aria-label={`Update status for ${order.id}`}
                        value={order.status}
                        disabled={!canUpdateStatus}
                        onChange={(e) => {
                          const res = controller.changeOrderStatus(
                            order.id,
                            e.target.value as OrderStatus,
                            store.data.currentUser?.name
                          );
                          showToast(res.message, res.tone);
                        }}
                      >
                        {orderStatuses.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }
                if (field.key === "shippingMethod") {
                  return (
                    <div key={field.key} className="ec-order-field">
                      <span className="ec-field-label">{field.label}</span>
                      <span>{order.shippingMethod}</span>
                    </div>
                  );
                }
                return (
                  <div key={field.key} className="ec-order-field">
                    <span className="ec-field-label">{field.label}</span>
                    <span>{formatCustomFieldValue(field, order.customFields?.[field.key])}</span>
                  </div>
                );
              })}
            </article>
          ))}
        </div>
      </section>
    </>
  );
}

function EcommerceCustomersView({ officeId }: { officeId: string }) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { confirmDialog, showToast } = useUiFeedback();
  const { openCustomerDetails, openCustomerForm } = useEcommerceModals(officeId);
  const [search, setSearch] = useState("");

  const page = store.getOfficeWorkspaceConfig(officeId).pages.customers;
  const visibleFields = page.fields.filter((f) => f.showInTable);
  const showCountWidget = page.widgets.find((w) => w.id === "show_count");
  const hasAnyAction =
    page.actions.view !== false || page.actions.edit !== false || page.actions.delete !== false;

  const listedCustomers = useMemo(
    () => state.customers.filter((c) => !c.archived),
    [state.customers]
  );
  const query = search.trim().toLowerCase();
  const filteredCustomers = useMemo(
    () =>
      listedCustomers.filter((customer) =>
        [
          customer.name,
          customer.email,
          customer.phone,
          customer.address,
          ...Object.values(customer.customFields || {}),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)
      ),
    [listedCustomers, query]
  );

  const renderCustomerCell = (customer: (typeof listedCustomers)[number], field: OfficeFieldConfig) => {
    if (field.key === "name") return <strong>{customer.name}</strong>;
    if (field.key === "email") return customer.email;
    if (field.key === "address") return customer.address;
    if (field.key === "phone") return customer.phone;
    return formatCustomFieldValue(field, customer.customFields?.[field.key]);
  };

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          {page.description ? <p className="ec-page-description">{page.description}</p> : null}
        </div>
        {page.actions.add !== false ? (
          <div className="page-actions">
            <button type="button" className="btn btn-primary" onClick={() => openCustomerForm()}>
              <QrewIcon name="plus" /> Add {page.singularName}
            </button>
          </div>
        ) : null}
      </header>

      {(page.actions.showSearch !== false || showCountWidget?.enabled !== false) ? (
        <div className="ec-table-toolbar">
          {page.actions.showSearch !== false ? (
            <label className="form-group">
              <span className="form-label">Search {page.pluralName.toLowerCase()}</span>
              <input
                className="form-input"
                type="search"
                placeholder="Name, email, phone or address"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          ) : null}
          {showCountWidget?.enabled !== false ? (
            <span className="ec-muted">
              {listedCustomers.length} {page.pluralName.toLowerCase()}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="table-wrapper">
        <table className="data-table" aria-label={page.title}>
          <thead>
            <tr>
              <th>SL</th>
              {visibleFields.map((field) => (
                <th key={field.key}>{field.label}</th>
              ))}
              {hasAnyAction ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {!listedCustomers.length ? (
              <tr>
                <td colSpan={visibleFields.length + (hasAnyAction ? 2 : 1)}>
                  <EmptyState
                    title={`No ${page.pluralName.toLowerCase()} yet`}
                    description={`Add a ${page.singularName.toLowerCase()} to get started.`}
                  />
                </td>
              </tr>
            ) : !filteredCustomers.length ? (
              <tr>
                <td colSpan={visibleFields.length + (hasAnyAction ? 2 : 1)}>
                  <span className="ec-muted">
                    No {page.pluralName.toLowerCase()} match your search.
                  </span>
                </td>
              </tr>
            ) : (
              filteredCustomers.map((customer, index) => (
                <tr key={customer.id}>
                  <td>{index + 1}</td>
                  {visibleFields.map((field) => (
                    <td key={field.key}>{renderCustomerCell(customer, field)}</td>
                  ))}
                  {hasAnyAction ? (
                    <td>
                      <div className="table-actions">
                        {page.actions.view !== false ? (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title={`View ${page.singularName.toLowerCase()} details`}
                            aria-label={`View details for ${customer.name}`}
                            onClick={() => openCustomerDetails(customer.id)}
                          >
                            <QrewIcon name="eye" />
                          </button>
                        ) : null}
                        {page.actions.edit !== false ? (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title={`Edit ${page.singularName.toLowerCase()}`}
                            aria-label={`Edit ${customer.name}`}
                            onClick={() => openCustomerForm(customer.id)}
                          >
                            <QrewIcon name="edit" />
                          </button>
                        ) : null}
                        {page.actions.delete !== false ? (
                          <button
                            type="button"
                            className="action-icon-btn danger"
                            title={`Delete ${page.singularName.toLowerCase()}`}
                            aria-label={`Delete ${customer.name}`}
                            onClick={() => {
                              confirmDialog({
                                title: `Delete ${page.singularName}`,
                                message: `Remove ${customer.name} from the ${page.singularName.toLowerCase()} directory? Existing order history will be preserved.`,
                                confirmText: `Delete ${page.singularName}`,
                                confirmClass: "btn-danger",
                                showDoNotAskAgain: false,
                                onConfirm: () => {
                                  const res = controller.archiveCustomer(customer.id);
                                  showToast(res.message, res.tone);
                                },
                              });
                            }}
                          >
                            <QrewIcon name="trash" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function EcommerceProductsView({ officeId }: { officeId: string }) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { confirmDialog, showToast } = useUiFeedback();
  const { openProductDetails, openProductForm } = useEcommerceModals(officeId);

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const page = wsConfig.pages.products;
  const pageSize = Math.max(2, page.pageSize || PRODUCTS_PAGE_SIZE);
  const visibleFields = page.fields.filter((f) => f.showInTable);
  const showRatingInGrid = page.fields.find((f) => f.key === "rating")?.showInTable !== false;
  const hasActions =
    page.actions.view !== false ||
    page.actions.edit !== false ||
    page.actions.archive !== false;

  const [layoutMode, setLayoutMode] = useState<"grid" | "list">(page.defaultLayout || "list");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [sortMode, setSortMode] = useState("name");
  const [pageNum, setPageNum] = useState(1);
  const [showArchived, setShowArchived] = useState(false);

  const archivedProducts = useMemo(
    () => state.products.filter((p) => p.archived),
    [state.products]
  );
  const listedProducts = useMemo(
    () => state.products.filter((p) => Boolean(p.archived) === showArchived),
    [state.products, showArchived]
  );
  const categories = [
    ...new Set([
      ...(page.lists.categories || []),
      ...listedProducts.map((p) => p.category).filter(Boolean),
    ]),
  ].sort();

  const filteredSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listedProducts
      .filter((p) => {
        if (
          q &&
          ![p.name, p.sku, p.category, ...Object.values(p.customFields || {})]
            .join(" ")
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        if (categoryFilter && p.category !== categoryFilter) return false;
        if (stockFilter && productStockStatus(p) !== stockFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortMode === "price-asc") return (Number(a.price) || 0) - (Number(b.price) || 0);
        if (sortMode === "price-desc") return (Number(b.price) || 0) - (Number(a.price) || 0);
        if (sortMode === "stock-desc") return productAvailable(b) - productAvailable(a);
        if (sortMode === "rating-desc") {
          const mA = reviewMetrics(a.id, state.reviews);
          const mB = reviewMetrics(b.id, state.reviews);
          return (mB.count ? mB.average : 0) - (mA.count ? mA.average : 0);
        }
        return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      });
  }, [listedProducts, search, categoryFilter, stockFilter, sortMode, state.reviews]);

  const pageCount = Math.max(1, Math.ceil(filteredSorted.length / pageSize));
  const safePage = Math.min(pageNum, pageCount);
  const start = (safePage - 1) * pageSize;
  const visibleProducts = filteredSorted.slice(start, start + pageSize);

  const selectProductList = (archived: boolean) => {
    setShowArchived(archived);
    setSearch("");
    setCategoryFilter("");
    setStockFilter("");
    setSortMode("name");
    setPageNum(1);
  };

  const renderActions = (product: (typeof listedProducts)[number]) => (
    <div className="table-actions ec-product-actions">
      {showArchived ? (
        <>
          {page.actions.restore !== false ? (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const result = controller.restoreProduct(product.id);
                showToast(result.message, result.tone);
              }}
            >
              Restore
            </button>
          ) : null}
          {page.actions.deletePermanent !== false ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                confirmDialog({
                  title: `Permanently delete ${page.singularName.toLowerCase()}`,
                  message: `Permanently delete ${product.name}? This cannot be undone. Existing orders and stock history will be preserved.`,
                  confirmText: "Delete permanently",
                  confirmClass: "btn-danger",
                  showDoNotAskAgain: false,
                  onConfirm: () => {
                    const result = controller.deleteArchivedProduct(product.id);
                    showToast(result.message, result.tone);
                  },
                });
              }}
            >
              Delete
            </button>
          ) : null}
        </>
      ) : (
        <>
          {page.actions.view !== false ? (
            <button
              type="button"
              className="action-icon-btn"
              title={`View ${page.singularName.toLowerCase()}`}
              aria-label={`View product ${product.name}`}
              onClick={() => openProductDetails(product.id)}
            >
              <QrewIcon name="eye" />
            </button>
          ) : null}
          {page.actions.edit !== false ? (
            <button
              type="button"
              className="action-icon-btn"
              title={`Edit ${page.singularName.toLowerCase()}`}
              aria-label={`Edit product ${product.name}`}
              onClick={() => openProductForm(product.id)}
            >
              <QrewIcon name="edit" size={16} />
            </button>
          ) : null}
          {page.actions.archive !== false ? (
            <details className="ec-product-more-actions">
              <summary
                className="action-icon-btn"
                aria-label={`More actions for ${product.name}`}
                title="More actions"
              >
                <QrewIcon name="moreVertical" />
              </summary>
              <div className="ec-product-more-menu">
                <button
                  type="button"
                  onClick={() => {
                    confirmDialog({
                      title: `Archive ${page.singularName.toLowerCase()}`,
                      message: `Archive ${product.name} from ${page.pluralName} and Inventory? Existing orders and stock history will be preserved.`,
                      confirmText: `Archive ${page.singularName.toLowerCase()}`,
                      confirmClass: "btn-primary",
                      showDoNotAskAgain: false,
                      onConfirm: () => {
                        const result = controller.archiveProduct(product.id);
                        showToast(result.message, result.tone);
                      },
                    });
                  }}
                >
                  Archive
                </button>
              </div>
            </details>
          ) : null}
        </>
      )}
    </div>
  );

  const renderProductCell = (product: (typeof listedProducts)[number], field: OfficeFieldConfig) => {
    if (field.key === "name") {
      return (
        <div className="ec-product-cell">
          <ProductRowThumb product={product} />
          <div className="ec-product-row-info">
            <button
              type="button"
              className="ec-product-name-button"
              title={`View ${page.singularName.toLowerCase()} details`}
              aria-label={`View details for ${product.name}`}
              onClick={() => openProductDetails(product.id)}
            >
              {product.name}
            </button>
          </div>
        </div>
      );
    }
    if (field.key === "category") return product.category;
    if (field.key === "sku") return <span className="ec-product-sku">{product.sku}</span>;
    if (field.key === "price") {
      return formatProductPrice(product.price, wsConfig.currencySymbol);
    }
    if (field.key === "rating") {
      return (
        <div className="ec-table-rating">
          <ProductRatingCell product={product} reviews={state.reviews} />
        </div>
      );
    }
    if (field.key === "minimum") return product.minimum;
    if (field.key === "stockStatus") return <StockStatusBadge product={product} />;
    if (field.key === "description") return product.description;
    return formatCustomFieldValue(field, product.customFields?.[field.key]);
  };

  const emptyTitle = showArchived
    ? `No archived ${page.pluralName.toLowerCase()}`
    : `No ${page.pluralName.toLowerCase()} yet`;
  const emptyDescription = showArchived
    ? `${page.pluralName} you archive or delete will appear here.`
    : `Add a ${page.singularName.toLowerCase()} to get started.`;

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          {showArchived ? (
            <p className="ec-page-description">
              Restore {page.pluralName.toLowerCase()} that have been archived.
            </p>
          ) : page.description ? (
            <p className="ec-page-description">{page.description}</p>
          ) : null}
        </div>
        <div className="page-actions">
          {page.actions.showArchivedTab !== false ? (
            <button
              type="button"
              className={`btn ${showArchived ? "btn-primary" : "btn-secondary"}`}
              aria-pressed={showArchived}
              onClick={() => selectProductList(!showArchived)}
            >
              <QrewIcon name="archive" /> Archived ({archivedProducts.length})
            </button>
          ) : null}
          {page.actions.add !== false ? (
            <button
              type="button"
              className={`btn ${showArchived ? "btn-secondary" : "btn-primary"}`}
              onClick={() => {
                selectProductList(false);
                openProductForm();
              }}
            >
              <QrewIcon name="plus" /> Add {page.singularName}
            </button>
          ) : null}
        </div>
      </header>

      {(page.actions.showSearch !== false ||
        page.actions.showFilters !== false ||
        page.actions.showLayoutToggle !== false) ? (
        <div className="ec-table-toolbar ec-products-toolbar">
          {page.actions.showSearch !== false ? (
            <label className="form-group">
              <span className="form-label">Search</span>
              <input
                className="form-input"
                type="search"
                placeholder="Name, SKU or category"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPageNum(1);
                }}
              />
            </label>
          ) : null}
          {page.actions.showFilters !== false ? (
            <>
              <label className="form-group">
                <span className="form-label">Category</span>
                <select
                  className="form-input"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPageNum(1);
                  }}
                >
                  <option value="">All categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-group">
                <span className="form-label">Stock status</span>
                <select
                  className="form-input"
                  value={stockFilter}
                  onChange={(e) => {
                    setStockFilter(e.target.value);
                    setPageNum(1);
                  }}
                >
                  <option value="">All stock</option>
                  <option value="In Stock">In Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Out of Stock">Out of Stock</option>
                </select>
              </label>
              <label className="form-group">
                <span className="form-label">Sort by</span>
                <select
                  className="form-input"
                  value={sortMode}
                  onChange={(e) => {
                    setSortMode(e.target.value);
                    setPageNum(1);
                  }}
                >
                  <option value="name">Name</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                  <option value="stock-desc">Available stock</option>
                  <option value="rating-desc">Rating</option>
                </select>
              </label>
            </>
          ) : null}
          {page.actions.showLayoutToggle !== false ? (
            <div className="ec-toolbar-view">
              <LayoutToggle mode={layoutMode} onChange={setLayoutMode} />
            </div>
          ) : null}
        </div>
      ) : null}

      {layoutMode === "list" ? (
        <div className="table-wrapper ec-layout-panel">
          <table className="data-table ec-products-table" aria-label={page.title}>
            <thead>
              <tr>
                <th>SL</th>
                {visibleFields.map((field) => (
                  <th key={field.key}>{field.label}</th>
                ))}
                {hasActions ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {!listedProducts.length ? (
                <tr>
                  <td colSpan={visibleFields.length + (hasActions ? 2 : 1)}>
                    <EmptyState title={emptyTitle} description={emptyDescription} />
                  </td>
                </tr>
              ) : (
                visibleProducts.map((product, index) => (
                  <tr key={product.id}>
                    <td>{start + index + 1}</td>
                    {visibleFields.map((field) => (
                      <td
                        key={field.key}
                        className={field.key === "price" ? "ec-product-price" : undefined}
                      >
                        {renderProductCell(product, field)}
                      </td>
                    ))}
                    {hasActions ? <td>{renderActions(product)}</td> : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <section className="ec-product-grid ec-layout-panel" aria-label={`${page.title} grid`}>
          {!listedProducts.length ? (
            <EmptyState title={emptyTitle} description={emptyDescription} />
          ) : (
            visibleProducts.map((product) => (
              <article key={product.id} className="ec-product-card">
                <div className="ec-product-card-media">
                  <div className="ec-product-card-badge">
                    <StockStatusBadge product={product} />
                  </div>
                  <button
                    type="button"
                    className="ec-product-card-image-btn"
                    title={`View ${page.singularName.toLowerCase()} details`}
                    aria-label={`View details for ${product.name}`}
                    onClick={() => openProductDetails(product.id)}
                  >
                    <ProductRowThumb product={product} />
                  </button>
                </div>
                <div className="ec-product-card-content">
                  <div className="ec-product-card-meta">
                    <span>{product.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="ec-product-card-sku">{product.sku}</span>
                  </div>
                  <button
                    type="button"
                    className="ec-product-name-button ec-product-card-title"
                    title={`View ${page.singularName.toLowerCase()} details`}
                    aria-label={`View details for ${product.name}`}
                    onClick={() => openProductDetails(product.id)}
                  >
                    {product.name}
                  </button>
                  <div className="ec-product-card-price-row">
                    <strong className="ec-product-card-price">
                      {formatProductPrice(product.price, wsConfig.currencySymbol)}
                    </strong>
                    <span className="ec-product-card-stock-meta">
                      {productAvailable(product)} available
                    </span>
                  </div>
                  <div className="ec-product-card-bottom">
                    {showRatingInGrid ? (
                      <div className="ec-product-card-rating-line">
                        <ProductRatingCell product={product} reviews={state.reviews} />
                      </div>
                    ) : (
                      <span />
                    )}
                    {hasActions ? renderActions(product) : null}
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {listedProducts.length > 0 && filteredSorted.length === 0 ? (
        <p className="ec-layout-empty ec-muted">
          No {page.pluralName.toLowerCase()} match these filters.
        </p>
      ) : null}

      {filteredSorted.length > pageSize ? (
        <nav className="ec-product-pagination" aria-label="Product pages">
          <span className="ec-muted">
            Showing {start + 1}–{Math.min(start + pageSize, filteredSorted.length)} of{" "}
            {filteredSorted.length}
          </span>
          <div>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={safePage <= 1}
              onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={safePage >= pageCount}
              onClick={() => setPageNum((p) => Math.min(pageCount, p + 1))}
            >
              Next
            </button>
          </div>
        </nav>
      ) : null}
    </>
  );
}

function EcommerceInventoryView({ officeId }: { officeId: string }) {
  const { state } = useEcommerceStore();
  const { store } = useQrewStore();
  const { openStockForm, openStockHistory, openStockTransaction } = useEcommerceModals(officeId);

  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const page = wsConfig.pages.inventory;
  const productsPage = wsConfig.pages.products;
  const visibleFields = page.fields.filter((f) => f.showInTable);
  const showStockTab = page.actions.showStockTab !== false;
  const showHistoryTab = page.actions.showHistoryTab !== false;

  const [tab, setTab] = useState<"stock" | "history">(showStockTab ? "stock" : "history");
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">(page.defaultLayout || "list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [sortMode, setSortMode] = useState("name");

  const [historySearch, setHistorySearch] = useState("");
  const [historyProduct, setHistoryProduct] = useState("");
  const [historyType, setHistoryType] = useState("");
  const [historyFrom, setHistoryFrom] = useState("");

  const activeTab =
    tab === "stock" && !showStockTab && showHistoryTab
      ? "history"
      : tab === "history" && !showHistoryTab && showStockTab
        ? "stock"
        : tab;

  const listedProducts = useMemo(
    () => state.products.filter((p) => !p.archived),
    [state.products]
  );
  const totalStock = listedProducts.reduce((sum, p) => sum + p.stock, 0);
  const lowStock = listedProducts.filter(
    (p) => productAvailable(p) > 0 && productAvailable(p) <= p.minimum
  ).length;
  const outOfStock = listedProducts.filter((p) => productAvailable(p) <= 0).length;
  const categories = [
    ...new Set([
      ...(productsPage.lists.categories || []),
      ...listedProducts.map((p) => p.category).filter(Boolean),
    ]),
  ].sort();

  const kpi = (id: string) => page.widgets.find((w) => w.id === id);
  const kpiTotal = kpi("kpi_total_products");
  const kpiOnHand = kpi("kpi_on_hand");
  const kpiLow = kpi("kpi_low_stock");
  const kpiOut = kpi("kpi_out_of_stock");

  const hasRowActions =
    page.actions.addStock !== false ||
    page.actions.reduceStock !== false ||
    page.actions.viewHistory !== false;

  const lastMovementByProduct = useMemo(() => {
    const map = new Map<string, string>();
    const sorted = state.stockHistory
      .slice()
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    sorted.forEach((entry) => {
      if (!map.has(entry.productId)) map.set(entry.productId, entry.date);
    });
    return map;
  }, [state.stockHistory]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listedProducts
      .filter((p) => {
        if (q && !`${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(q)) return false;
        if (statusFilter && productStockStatus(p) !== statusFilter) return false;
        if (categoryFilter && p.category !== categoryFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortMode === "stock-desc") return b.stock - a.stock;
        if (sortMode === "available-desc") return productAvailable(b) - productAvailable(a);
        if (sortMode === "status") return productStockStatus(a).localeCompare(productStockStatus(b));
        return a.name.localeCompare(b.name);
      });
  }, [listedProducts, search, statusFilter, categoryFilter, sortMode]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return state.stockHistory
      .slice()
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((entry) => {
        const hay = [
          entry.id,
          entry.productName,
          entry.sku,
          entry.supplierName,
          entry.referenceNumber,
          entry.reason,
        ]
          .join(" ")
          .toLowerCase();
        if (q && !hay.includes(q)) return false;
        if (historyProduct && entry.productId !== historyProduct) return false;
        const entryType = entry.transactionType || entry.type || "";
        if (historyType && !entryType.includes(historyType)) return false;
        if (historyFrom && entry.date.slice(0, 10) < historyFrom) return false;
        return true;
      });
  }, [state.stockHistory, historySearch, historyProduct, historyType, historyFrom]);

  const renderStockActions = (product: (typeof listedProducts)[number]) => (
    <div className="table-actions ec-inventory-actions">
      {page.actions.addStock !== false ? (
        <button
          type="button"
          className="action-icon-btn"
          title="Add stock"
          aria-label={`Add stock for ${product.name}`}
          onClick={() => openStockForm(product.id, "add")}
        >
          <QrewIcon name="plus" />
        </button>
      ) : null}
      {page.actions.reduceStock !== false ? (
        <button
          type="button"
          className="action-icon-btn"
          title="Reduce stock"
          aria-label={`Reduce stock for ${product.name}`}
          disabled={productAvailable(product) <= 0}
          onClick={() => openStockForm(product.id, "reduce")}
        >
          <QrewIcon name="minus" />
        </button>
      ) : null}
      {page.actions.viewHistory !== false ? (
        <button
          type="button"
          className="action-icon-btn"
          title="View stock history"
          aria-label={`View stock history for ${product.name}`}
          onClick={() => openStockHistory(product.id)}
        >
          <QrewIcon name="audit" />
        </button>
      ) : null}
    </div>
  );

  const renderInventoryCell = (
    product: (typeof listedProducts)[number],
    field: OfficeFieldConfig
  ) => {
    const lastDate = lastMovementByProduct.get(product.id);
    if (field.key === "name") {
      return (
        <div className="ec-product-cell">
          <ProductRowThumb product={product} />
          <div className="ec-product-row-info">
            <strong>{product.name}</strong>
            {lastDate ? (
              <small className="ec-table-secondary">{formatDateTime(lastDate)}</small>
            ) : null}
          </div>
        </div>
      );
    }
    if (field.key === "sku") return product.sku;
    if (field.key === "category") return product.category;
    if (field.key === "stock") return <strong>{product.stock}</strong>;
    if (field.key === "committed") return product.committed || 0;
    if (field.key === "available") return productAvailable(product);
    if (field.key === "unavailable") return product.unavailable || 0;
    if (field.key === "incoming") return product.incoming || 0;
    if (field.key === "stockStatus") return <StockStatusBadge product={product} />;
    return formatCustomFieldValue(field, product.customFields?.[field.key]);
  };

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          {page.description ? <p className="ec-page-description">{page.description}</p> : null}
        </div>
        {page.actions.addStock !== false ? (
          <div className="page-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!listedProducts.length}
              onClick={() => {
                if (listedProducts[0]) openStockForm(listedProducts[0].id, "add");
              }}
            >
              <QrewIcon name="plus" /> Add stock
            </button>
          </div>
        ) : null}
      </header>

      {(kpiTotal?.enabled !== false ||
        kpiOnHand?.enabled !== false ||
        kpiLow?.enabled !== false ||
        kpiOut?.enabled !== false) ? (
        <section className="ec-summary-grid" aria-label="Inventory overview">
          {kpiTotal?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiTotal?.label || "Total products"}</span>
              <strong>{listedProducts.length}</strong>
            </article>
          ) : null}
          {kpiOnHand?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiOnHand?.label || "Total on-hand stock"}</span>
              <strong>{totalStock}</strong>
            </article>
          ) : null}
          {kpiLow?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiLow?.label || "Low stock items"}</span>
              <strong>{lowStock}</strong>
            </article>
          ) : null}
          {kpiOut?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiOut?.label || "Out of stock items"}</span>
              <strong>{outOfStock}</strong>
            </article>
          ) : null}
        </section>
      ) : null}

      {(showStockTab || showHistoryTab) ? (
        <div className="ec-product-tabs" role="tablist">
          {showStockTab ? (
            <button
              type="button"
              className={`ec-product-tab${activeTab === "stock" ? " active" : ""}`}
              role="tab"
              aria-selected={activeTab === "stock"}
              onClick={() => setTab("stock")}
            >
              Stock
            </button>
          ) : null}
          {showHistoryTab ? (
            <button
              type="button"
              className={`ec-product-tab${activeTab === "history" ? " active" : ""}`}
              role="tab"
              aria-selected={activeTab === "history"}
              onClick={() => setTab("history")}
            >
              Stock history
            </button>
          ) : null}
        </div>
      ) : null}

      {activeTab === "stock" ? (
        <section>
          {(page.actions.showSearch !== false || page.actions.showFilters !== false) ? (
            <div className="ec-table-toolbar ec-inventory-toolbar">
              {page.actions.showSearch !== false ? (
                <label className="form-group">
                  <span className="form-label">Search inventory</span>
                  <input
                    className="form-input"
                    type="search"
                    placeholder="Product name or SKU"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              ) : null}
              {page.actions.showFilters !== false ? (
                <>
                  <label className="form-group">
                    <span className="form-label">Stock status</span>
                    <select
                      className="form-select"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      <option value="In Stock">In Stock</option>
                      <option value="Low Stock">Low Stock</option>
                      <option value="Out of Stock">Out of Stock</option>
                    </select>
                  </label>
                  <label className="form-group">
                    <span className="form-label">Category</span>
                    <select
                      className="form-select"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="form-group">
                    <span className="form-label">Sort</span>
                    <select
                      className="form-select"
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value)}
                    >
                      <option value="name">Product name</option>
                      <option value="stock-desc">On-hand: high to low</option>
                      <option value="available-desc">Available: high to low</option>
                      <option value="status">Stock status</option>
                    </select>
                  </label>
                </>
              ) : null}
            </div>
          ) : null}

          {page.actions.showLayoutToggle !== false ? (
            <div className="ec-inventory-view-toolbar">
              <LayoutToggle mode={layoutMode} onChange={setLayoutMode} />
            </div>
          ) : null}

          {layoutMode === "list" ? (
            <div className="table-wrapper ec-layout-panel">
              <table className="data-table ec-inventory-table" aria-label={page.title}>
                <thead>
                  <tr>
                    {visibleFields.map((field) => (
                      <th key={field.key}>{field.label}</th>
                    ))}
                    {hasRowActions ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {!listedProducts.length ? (
                    <tr>
                      <td colSpan={visibleFields.length + (hasRowActions ? 1 : 0)}>
                        <EmptyState
                          title="No inventory items"
                          description="Add products to manage stock."
                        />
                      </td>
                    </tr>
                  ) : !filteredProducts.length ? (
                    <tr>
                      <td colSpan={visibleFields.length + (hasRowActions ? 1 : 0)}>
                        <span className="ec-muted">No inventory items match these filters.</span>
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((product) => (
                      <tr key={product.id}>
                        {visibleFields.map((field) => (
                          <td key={field.key}>{renderInventoryCell(product, field)}</td>
                        ))}
                        {hasRowActions ? <td>{renderStockActions(product)}</td> : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <section className="ec-inventory-grid ec-layout-panel" aria-label="Inventory grid">
              {!listedProducts.length ? (
                <EmptyState title="No inventory items" description="Add products to manage stock." />
              ) : !filteredProducts.length ? (
                <p className="ec-layout-empty ec-muted">No inventory items match these filters.</p>
              ) : (
                filteredProducts.map((product) => {
                  const lastDate = lastMovementByProduct.get(product.id);
                  return (
                    <article key={product.id} className="ec-inventory-card">
                      <div className="ec-inventory-card-media">
                        <div className="ec-product-card-badge">
                          <StockStatusBadge product={product} />
                        </div>
                        <ProductRowThumb product={product} />
                      </div>
                      <div className="ec-inventory-card-body">
                        <div className="ec-product-card-meta">
                          <span>{product.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="ec-product-card-sku">{product.sku}</span>
                        </div>
                        <strong className="ec-inventory-card-title">{product.name}</strong>
                        {lastDate ? (
                          <small className="ec-table-secondary">
                            Last movement · {formatDateTime(lastDate)}
                          </small>
                        ) : null}
                      <div className="ec-inventory-card-stats">
                        <div>
                          <span>On hand</span>
                          <strong>{product.stock}</strong>
                        </div>
                        <div>
                          <span>Committed</span>
                          <strong>{product.committed || 0}</strong>
                        </div>
                        <div>
                          <span>Available</span>
                          <strong>{productAvailable(product)}</strong>
                        </div>
                        <div>
                          <span>Unavailable</span>
                          <strong>{product.unavailable || 0}</strong>
                        </div>
                        <div>
                          <span>Incoming</span>
                          <strong>{product.incoming || 0}</strong>
                        </div>
                      </div>
                      {renderStockActions(product)}
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          )}
        </section>
      ) : (
        <section>
          <div className="ec-table-toolbar ec-inventory-toolbar">
            <label className="form-group">
              <span className="form-label">Search history</span>
              <input
                className="form-input"
                type="search"
                placeholder="Product, SKU, supplier or reference"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
              />
            </label>
            <label className="form-group">
              <span className="form-label">Product</span>
              <select
                className="form-select"
                value={historyProduct}
                onChange={(e) => setHistoryProduct(e.target.value)}
              >
                <option value="">All products</option>
                {listedProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-group">
              <span className="form-label">Transaction type</span>
              <select
                className="form-select"
                value={historyType}
                onChange={(e) => setHistoryType(e.target.value)}
              >
                <option value="">All types</option>
                <option value="Stock In">Stock In</option>
                <option value="Stock Out">Stock Out</option>
                <option value="Order Fulfillment">Order Fulfillment</option>
                <option value="Stock Reservation Release">Stock Reservation Release</option>
                <option value="Initial stock">Initial stock</option>
              </select>
            </label>
            <label className="form-group">
              <span className="form-label">Date from</span>
              <input
                className="form-input"
                type="date"
                value={historyFrom}
                onChange={(e) => setHistoryFrom(e.target.value)}
              />
            </label>
          </div>
          <StockHistoryTable
            entries={filteredHistory}
            products={state.products}
            onInspectEntry={openStockTransaction}
          />
        </section>
      )}
    </>
  );
}

function EcommerceSuppliersView({ officeId }: { officeId: string }) {
  const { state, controller } = useEcommerceStore();
  const { store } = useQrewStore();
  const { confirmDialog, showToast } = useUiFeedback();
  const { openSupplierDetails, openSupplierForm } = useEcommerceModals(officeId);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const page = store.getOfficeWorkspaceConfig(officeId).pages.suppliers;
  const visibleFields = page.fields.filter((f) => f.showInTable);
  const statusOptions = page.lists.statuses?.length
    ? page.lists.statuses
    : ["Active", "Inactive"];
  const hasActions =
    page.actions.view !== false ||
    page.actions.edit !== false ||
    page.actions.toggleStatus !== false ||
    page.actions.delete !== false;

  const listedSuppliers = useMemo(
    () => state.suppliers.filter((s) => !s.archived),
    [state.suppliers]
  );
  const activeSuppliers = listedSuppliers.filter((s) => s.status === "Active");
  const inactiveSuppliers = listedSuppliers.filter((s) => s.status !== "Active");
  const suppliedProductIds = new Set(
    state.stockHistory.filter((entry) => entry.supplierId).map((entry) => entry.productId)
  );

  const kpi = (id: string) => page.widgets.find((w) => w.id === id);
  const kpiTotal = kpi("kpi_total_suppliers");
  const kpiActive = kpi("kpi_active_suppliers");
  const kpiInactive = kpi("kpi_inactive_suppliers");
  const kpiSupplied = kpi("kpi_products_supplied");

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listedSuppliers.filter((s) => {
      const hay = [
        s.name,
        s.contactPerson,
        s.email,
        s.phone,
        s.address,
        ...Object.values(s.customFields || {}),
      ]
        .join(" ")
        .toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      return true;
    });
  }, [listedSuppliers, search, statusFilter]);

  const renderSupplierCell = (
    supplier: (typeof listedSuppliers)[number],
    field: OfficeFieldConfig
  ) => {
    if (field.key === "name") return <strong>{supplier.name}</strong>;
    if (field.key === "contactPerson") return supplier.contactPerson || "—";
    if (field.key === "email") return supplier.email || "—";
    if (field.key === "phone") return supplier.phone || "—";
    if (field.key === "address") return supplier.address || "—";
    if (field.key === "website") return supplier.website || "—";
    if (field.key === "notes") return supplier.notes || "—";
    if (field.key === "productsSupplied") {
      return new Set(
        state.stockHistory
          .filter((entry) => entry.supplierId === supplier.id)
          .map((entry) => entry.productId)
      ).size;
    }
    if (field.key === "status") return <StatusPill status={supplier.status} />;
    return formatCustomFieldValue(field, supplier.customFields?.[field.key]);
  };

  return (
    <>
      <header className="page-header ec-page-header">
        <div className="page-title-group">
          <h1 className="page-title">{page.title}</h1>
          {page.description ? <p className="ec-page-description">{page.description}</p> : null}
        </div>
        {page.actions.add !== false ? (
          <div className="page-actions">
            <button type="button" className="btn btn-primary" onClick={() => openSupplierForm()}>
              <QrewIcon name="plus" /> Add {page.singularName}
            </button>
          </div>
        ) : null}
      </header>

      {(kpiTotal?.enabled !== false ||
        kpiActive?.enabled !== false ||
        kpiInactive?.enabled !== false ||
        kpiSupplied?.enabled !== false) ? (
        <section className="ec-summary-grid" aria-label="Supplier overview">
          {kpiTotal?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiTotal?.label || `Total ${page.pluralName.toLowerCase()}`}</span>
              <strong>{listedSuppliers.length}</strong>
            </article>
          ) : null}
          {kpiActive?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiActive?.label || `Active ${page.pluralName.toLowerCase()}`}</span>
              <strong>{activeSuppliers.length}</strong>
            </article>
          ) : null}
          {kpiInactive?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiInactive?.label || `Inactive ${page.pluralName.toLowerCase()}`}</span>
              <strong>{inactiveSuppliers.length}</strong>
            </article>
          ) : null}
          {kpiSupplied?.enabled !== false ? (
            <article className="ec-summary-card">
              <span>{kpiSupplied?.label || "Products supplied"}</span>
              <strong>{suppliedProductIds.size}</strong>
            </article>
          ) : null}
        </section>
      ) : null}

      {(page.actions.showSearch !== false || page.actions.showFilters !== false) ? (
        <div className="ec-table-toolbar">
          {page.actions.showSearch !== false ? (
            <label className="form-group">
              <span className="form-label">Search {page.pluralName.toLowerCase()}</span>
              <input
                className="form-input"
                type="search"
                placeholder="Name, contact, email or phone"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          ) : null}
          {page.actions.showFilters !== false ? (
            <label className="form-group">
              <span className="form-label">Status</span>
              <select
                className="form-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All statuses</option>
                {statusOptions.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      <div className="table-wrapper">
        <table className="data-table" aria-label={page.title}>
          <thead>
            <tr>
              {visibleFields.map((field) => (
                <th key={field.key}>{field.label}</th>
              ))}
              {hasActions ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {!listedSuppliers.length ? (
              <tr>
                <td colSpan={visibleFields.length + (hasActions ? 1 : 0)}>
                  <EmptyState
                    title={`No ${page.pluralName.toLowerCase()} yet`}
                    description={`Add a ${page.singularName.toLowerCase()} to start linking stock receipts.`}
                  />
                </td>
              </tr>
            ) : !filteredSuppliers.length ? (
              <tr>
                <td colSpan={visibleFields.length + (hasActions ? 1 : 0)}>
                  <span className="ec-muted">
                    No {page.pluralName.toLowerCase()} match these filters.
                  </span>
                </td>
              </tr>
            ) : (
              filteredSuppliers.map((supplier) => (
                <tr key={supplier.id}>
                  {visibleFields.map((field) => (
                    <td key={field.key}>{renderSupplierCell(supplier, field)}</td>
                  ))}
                  {hasActions ? (
                    <td>
                      <div className="table-actions">
                        {page.actions.view !== false ? (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title={`View ${page.singularName.toLowerCase()}`}
                            aria-label={`View ${supplier.name}`}
                            onClick={() => openSupplierDetails(supplier.id)}
                          >
                            <QrewIcon name="eye" />
                          </button>
                        ) : null}
                        {page.actions.edit !== false ? (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title={`Edit ${page.singularName.toLowerCase()}`}
                            aria-label={`Edit ${supplier.name}`}
                            onClick={() => openSupplierForm(supplier.id)}
                          >
                            <QrewIcon name="edit" />
                          </button>
                        ) : null}
                        {page.actions.toggleStatus !== false ? (
                          <button
                            type="button"
                            className="action-icon-btn"
                            title={`${supplier.status === "Active" ? "Deactivate" : "Activate"} ${page.singularName.toLowerCase()}`}
                            aria-label={`${supplier.status === "Active" ? "Deactivate" : "Activate"} ${supplier.name}`}
                            onClick={() => {
                              const res = controller.toggleSupplierStatus(supplier.id);
                              showToast(res.message, res.tone);
                            }}
                          >
                            <QrewIcon name={supplier.status === "Active" ? "minus" : "plus"} />
                          </button>
                        ) : null}
                        {page.actions.delete !== false ? (
                          <button
                            type="button"
                            className="action-icon-btn danger"
                            title={`Delete ${page.singularName.toLowerCase()}`}
                            aria-label={`Delete ${supplier.name}`}
                            onClick={() => {
                              const hasReceipts = state.stockHistory.some(
                                (entry) => entry.supplierId === supplier.id
                              );
                              if (hasReceipts) {
                                confirmDialog({
                                  title: `${page.singularName} has purchase history`,
                                  message: `${supplier.name} cannot be deleted because stock receipts depend on it. Deactivate the ${page.singularName.toLowerCase()} instead.`,
                                  confirmText: `Deactivate ${page.singularName}`,
                                  confirmClass: "btn-secondary",
                                  showDoNotAskAgain: false,
                                  onConfirm: () => {
                                    const res = controller.deleteSupplier(supplier.id, true);
                                    showToast(res.message, res.tone);
                                  },
                                });
                                return;
                              }
                              confirmDialog({
                                title: `Delete ${page.singularName}`,
                                message: `Permanently remove ${supplier.name}?`,
                                confirmText: `Delete ${page.singularName}`,
                                confirmClass: "btn-danger",
                                showDoNotAskAgain: false,
                                onConfirm: () => {
                                  const res = controller.deleteSupplier(supplier.id, false);
                                  showToast(res.message, res.tone);
                                },
                              });
                            }}
                          >
                            <QrewIcon name="trash" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

const PAGE_TO_CONFIG_VIEW: Record<string, string> = {
  dashboard: "dashboard-config",
  customers: "customers-config",
  products: "products-config",
  inventory: "inventory-config",
  suppliers: "suppliers-config",
  orders: "orders-config",
  staffs: "staffs-config",
  files: "files-config",
  financials: "financials-config",
};

export function OfficeWorkspaceView({
  tenantId,
  officeId,
  view,
}: {
  tenantId: string;
  officeId: string;
  view: string;
}) {
  const router = useRouter();
  const { store } = useQrewStore();
  const office = store.getOfficeById(officeId);
  const { tenantSlug, officeSlug } = store.getOfficeRouteSlugs(officeId);
  const wsConfig = store.getOfficeWorkspaceConfig(officeId);
  const ecommerce = wsConfig.mode === "ecommerce";

  const resolvedPageKey =
    view === "dashboard" || view === "overview"
      ? "dashboard"
      : view === "clients"
        ? "customers"
        : view === "staffs" || view === "staff"
          ? "staffs"
          : view;

  useEffect(() => {
    if (
      !ecommerce &&
      (view === "orders" || view === "products" || view === "inventory" || view === "suppliers")
    ) {
      router.replace(routes.office(tenantSlug, officeSlug, "dashboard"));
    }
  }, [ecommerce, view, router, tenantSlug, officeSlug]);

  const pageCfg =
    wsConfig.pages[resolvedPageKey as keyof typeof wsConfig.pages] || wsConfig.pages.dashboard;

  if (!pageCfg.enabled) {
    const configView = PAGE_TO_CONFIG_VIEW[pageCfg.id] || "overview";
    return (
      <EmptyState
        title={`${pageCfg.title} is hidden`}
        description="This page has been disabled in Office Configuration for this branch."
        action={
          <Link
            href={routes.officeConfig(tenantSlug, officeSlug, configView)}
            className="btn btn-primary"
          >
            Enable in Office Config
          </Link>
        }
      />
    );
  }

  if (view === "clients") {
    return <EcommerceCustomersView key={officeId} officeId={officeId} />;
  }
  if (view === "staffs" || view === "staff") {
    return <OfficeStaffsView key={officeId} tenantId={tenantId} officeId={officeId} />;
  }

  if (ecommerce) {
    if (view === "dashboard" || view === "overview") {
      return (
        <EcommerceDashboardView
          key={officeId}
          officeId={officeId}
          officeName={office?.name || "Chittagong Store"}
        />
      );
    }
    if (view === "orders") return <EcommerceOrdersView key={officeId} officeId={officeId} />;
    if (view === "products") return <EcommerceProductsView key={officeId} officeId={officeId} />;
    if (view === "inventory") return <EcommerceInventoryView key={officeId} officeId={officeId} />;
    if (view === "suppliers") return <EcommerceSuppliersView key={officeId} officeId={officeId} />;
    return (
      <EcommerceDashboardView
        key={officeId}
        officeId={officeId}
        officeName={office?.name || "Chittagong Store"}
      />
    );
  }

  if (view === "files") {
    return <OfficeStandardRecordsView key={`${officeId}_files`} officeId={officeId} pageId="files" />;
  }
  if (view === "financials") {
    return (
      <OfficeStandardRecordsView
        key={`${officeId}_financials`}
        officeId={officeId}
        pageId="financials"
      />
    );
  }

  return (
    <EcommerceDashboardView
      key={officeId}
      officeId={officeId}
      officeName={office?.name || "Office"}
    />
  );
}
