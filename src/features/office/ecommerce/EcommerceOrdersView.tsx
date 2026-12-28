"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useCommerceOfficeSettings, useCommerceOrderDetails, useCommerceOrders } from "@/api";
import { Can } from "@/components/providers/AccessProvider";
import {
  Badge,
  Button,
  DataTable,
  Input,
  PageHeader,
  QrewIcon,
  Select,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { OrderDto, OrderSource, OrderStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  buildDateRangeBounds,
  formatOrderNumber,
  getOrderSourceBadge,
  ORDER_STATUS_BADGE_VARIANT,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LIST,
  readOrderFilters,
} from "./commerce-orders-helpers";
import { CommerceOrderDetailDrawer } from "./CommerceOrderDetailDrawer";
import { formatIsoDate } from "./ecommerce-helpers";
import { EcommercePageSkeleton } from "./ecommerce-ui";
import { CreateCommerceOrderModal } from "./modals/CreateCommerceOrderModal";
import styles from "./ecommerce.module.css";

const PAGE_SIZE = 20;

export function EcommerceOrdersView({
  tenantId,
  officeId,
}: {
  readonly tenantId: string;
  readonly officeId: string;
}) {
  const terms = useTerms();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const linked = readOrderFilters(useSearchParams());
  const [statusFilter, setStatusFilter] = useState<string>(linked.status);
  const [sourceFilter, setSourceFilter] = useState<string>(linked.source);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [createSession, setCreateSession] = useState(0);
  const [detailOrderId, setDetailOrderId] = useState<string | null>(null);

  const dateBounds = useMemo(() => buildDateRangeBounds(fromDate, toDate), [fromDate, toDate]);

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const ordersQuery = useCommerceOrders(tenantId, officeId, {
    page,
    pageSize: PAGE_SIZE,
    ...(statusFilter ? { status: statusFilter as OrderStatus } : {}),
    ...(sourceFilter ? { source: sourceFilter as OrderSource } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    ...dateBounds,
  });

  const orders = useMemo(() => ordersQuery.data?.items ?? [], [ordersQuery.data?.items]);
  const currency = settingsQuery.data?.currency ?? null;
  const orderIds = useMemo(() => orders.map((o) => o.id), [orders]);
  const detailMap = useCommerceOrderDetails(tenantId, officeId, orderIds);

  if (ordersQuery.isPending || settingsQuery.isPending) return <EcommercePageSkeleton />;
  if (ordersQuery.error) {
    return (
      <Stack gap="4">
        <PageHeader title="Orders" />
        <OfficeQueryErrorAlert
          error={ordersQuery.error}
          title="Could not load orders"
          onRetry={() => void ordersQuery.refetch()}
        />
      </Stack>
    );
  }
  if (settingsQuery.error) {
    return (
      <Stack gap="4">
        <PageHeader title="Orders" />
        <OfficeQueryErrorAlert
          error={settingsQuery.error}
          title={`Could not load ${terms.office} currency`}
          onRetry={() => void settingsQuery.refetch()}
        />
      </Stack>
    );
  }

  const meta = ordersQuery.data?.meta ?? {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: orders.length,
    totalPages: 1,
  };
  const hasFilters = Boolean(statusFilter || sourceFilter || search.trim() || fromDate || toDate);

  const columns: DataTableColumn<OrderDto>[] = [
    {
      key: "number",
      header: "Order",
      render: (order) => {
        const sourceBadge = getOrderSourceBadge(order);
        return (
          <Stack direction="horizontal" gap="2" align="center" wrap>
            <Button variant="ghost" size="sm" onClick={() => setDetailOrderId(order.id)}>
              <span className={styles.mono}>{formatOrderNumber(order.number)}</span>
            </Button>
            {sourceBadge ? <Badge variant={sourceBadge.variant}>{sourceBadge.label}</Badge> : null}
          </Stack>
        );
      },
    },
    {
      key: "customer",
      header: "Customer",
      render: (order) => (
        <Stack gap="1">
          <strong>{order.customerName}</strong>
          {order.customerPhone ? (
            <span className={styles.metaText}>{order.customerPhone}</span>
          ) : null}
        </Stack>
      ),
    },
    {
      key: "items",
      header: "Items",
      align: "right",
      render: (order) => {
        const detail = detailMap.get(order.id);
        if (!detail) return "—";
        const totalUnits = detail.items.reduce((sum, item) => sum + item.quantity, 0);
        return `${totalUnits} (${detail.items.length} ${detail.items.length === 1 ? "line" : "lines"})`;
      },
    },
    {
      key: "total",
      header: "Total",
      align: "right",
      render: (order) => formatMoney(order.totalMinor, order.currency),
    },
    {
      key: "status",
      header: "Status",
      render: (order) => (
        <Badge variant={ORDER_STATUS_BADGE_VARIANT[order.status]}>
          {ORDER_STATUS_LABELS[order.status]}
        </Badge>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (order) => formatIsoDate(order.createdAt),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (order) => (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`View order ${formatOrderNumber(order.number)}`}
          onClick={() => setDetailOrderId(order.id)}
        >
          <QrewIcon name="eye" size={15} />
        </Button>
      ),
    },
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title="Orders"
        description="Take orders with idempotent checkout, server-computed totals, and status tracking."
        actions={
          <Can permission="office.commerce.order.create" scope={officeScope}>
            <Button
              onClick={() => {
                setCreateSession((n) => n + 1);
                setCreateOpen(true);
              }}
              data-testid="create-order-btn"
            >
              <QrewIcon name="plus" size={15} />
              <span>Create order</span>
            </Button>
          </Can>
        }
      />

      <Toolbar>
        <Input
          placeholder="Search #number, customer, or phone"
          aria-label="Search orders"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Filter by order status"
          value={statusFilter}
          options={[
            { value: "", label: "All statuses" },
            ...ORDER_STATUS_LIST.map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] })),
          ]}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Filter by order source"
          value={sourceFilter}
          options={[
            { value: "", label: "All sources" },
            { value: "web", label: "Web orders" },
            { value: "admin", label: "Staff orders" },
          ]}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
        />
        <Input
          type="date"
          aria-label="From date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
        />
        <Input
          type="date"
          aria-label="To date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
        />
        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setStatusFilter("");
              setSourceFilter("");
              setSearch("");
              setFromDate("");
              setToDate("");
              setPage(1);
            }}
          >
            Clear
          </Button>
        ) : null}
      </Toolbar>

      <DataTable
        columns={columns}
        rows={orders}
        rowKey={(order) => order.id}
        emptyTitle="No orders found"
        emptyDescription="Create an order or adjust your filters."
      />

      {meta.totalPages > 1 ? (
        <Stack direction="horizontal" justify="between" align="center">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.totalItems} orders)
          </span>
          <Stack direction="horizontal" gap="2">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
            >
              Next
            </Button>
          </Stack>
        </Stack>
      ) : null}

      <CreateCommerceOrderModal
        key={`create-order-${createSession}`}
        open={createOpen}
        tenantId={tenantId}
        officeId={officeId}
        currency={currency}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setCreateOpen(false);
          setDetailOrderId(created.id);
        }}
      />

      <CommerceOrderDetailDrawer
        key={detailOrderId ?? "closed"}
        open={Boolean(detailOrderId)}
        tenantId={tenantId}
        officeId={officeId}
        orderId={detailOrderId}
        onClose={() => setDetailOrderId(null)}
      />
    </Stack>
  );
}
