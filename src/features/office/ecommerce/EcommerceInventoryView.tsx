"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useCommerceLowStock, useCommerceProductDetails, useCommerceProducts } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Grid,
  Input,
  PageHeader,
  QrewIcon,
  Stack,
  StatCard,
  Tabs,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  buildInventoryRows,
  buildLowStockRows,
  formatVariantOptions,
  getStockActionAccess,
  isLowStockVariant,
  type InventoryVariantRow,
} from "./commerce-stock-helpers";
import { EcommercePageSkeleton } from "./ecommerce-ui";
import { InventoryMovementHistoryTab } from "./InventoryMovementHistoryTab";
import { AdjustStockModal } from "./modals/AdjustStockModal";
import { ReceiveStockModal } from "./modals/ReceiveStockModal";
import { VariantMovementsDrawer } from "./VariantMovementsDrawer";
import styles from "./ecommerce.module.css";

const PAGE_SIZE = 20;

export function EcommerceInventoryView({
  tenantId,
  officeId,
}: {
  readonly tenantId: string;
  readonly officeId: string;
}) {
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canAdjustPerm = useCan("office.commerce.stock.adjust", officeScope).allowed;
  const canReceivePerm = useCan("office.commerce.stock.receive", officeScope).allowed;
  const canReadMovementsPerm = useCan("office.commerce.stock.read_movements", officeScope).allowed;

  const searchParams = useSearchParams();
  const initialLowStock = searchParams?.get("lowStock") === "1";

  const [tab, setTab] = useState("stock");
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(initialLowStock);
  const [stockPage, setStockPage] = useState(1);
  const [lowStockPage, setLowStockPage] = useState(1);

  const [adjustTarget, setAdjustTarget] = useState<InventoryVariantRow | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<InventoryVariantRow | null>(null);
  const [historyTarget, setHistoryTarget] = useState<InventoryVariantRow | null>(null);

  const productsQuery = useCommerceProducts(tenantId, officeId, {
    page: stockPage,
    pageSize: PAGE_SIZE,
    status: "active",
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const products = useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data?.items]);
  const productIds = useMemo(() => products.map((p) => p.id), [products]);
  const detailMap = useCommerceProductDetails(tenantId, officeId, productIds);

  const lowStockQuery = useCommerceLowStock(tenantId, officeId, {
    page: lowStockOnly ? lowStockPage : 1,
    pageSize: PAGE_SIZE,
  });

  const allVariantRows = useMemo(
    () => buildInventoryRows(products, detailMap, search),
    [products, detailMap, search]
  );
  const lowVariantRows = useMemo(
    () => buildLowStockRows(lowStockQuery.data?.items ?? [], search),
    [lowStockQuery.data?.items, search]
  );

  const displayedRows = lowStockOnly ? lowVariantRows : allVariantRows;
  const activeMeta = lowStockOnly ? lowStockQuery.data?.meta : productsQuery.data?.meta;

  const isPending = lowStockOnly ? lowStockQuery.isPending : productsQuery.isPending;
  const stockError = lowStockOnly ? lowStockQuery.error : productsQuery.error;

  if (isPending && tab === "stock") return <EcommercePageSkeleton />;
  if (stockError && tab === "stock") {
    return (
      <Stack gap="4">
        <PageHeader title="Inventory" />
        <OfficeQueryErrorAlert
          error={stockError}
          title="Could not load inventory"
          onRetry={() => {
            void productsQuery.refetch();
            void lowStockQuery.refetch();
          }}
        />
      </Stack>
    );
  }

  const totalOnHand = allVariantRows.reduce((sum, r) => sum + r.stockOnHand, 0);
  const outOfStockCount = allVariantRows.filter((r) => r.stockOnHand <= 0).length;
  const lowStockCount = lowStockQuery.data?.meta.totalItems ?? 0;

  const showActionsColumn = canReceivePerm || canAdjustPerm || canReadMovementsPerm;
  const stockColumns: DataTableColumn<InventoryVariantRow>[] = [
    { key: "product", header: "Product", render: (row) => <strong>{row.productName}</strong> },
    {
      key: "options",
      header: "Options",
      render: (row) => <span className={styles.metaText}>{formatVariantOptions(row.options)}</span>,
    },
    { key: "sku", header: "SKU", render: (row) => <span className={styles.mono}>{row.sku}</span> },
    { key: "onHand", header: "On hand", align: "right", render: (row) => String(row.stockOnHand) },
    {
      key: "threshold",
      header: "Threshold",
      align: "right",
      render: (row) => String(row.lowStockThreshold),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => {
        if (row.stockOnHand <= 0) return <Badge variant="danger">Out of stock</Badge>;
        if (isLowStockVariant(row.stockOnHand, row.lowStockThreshold)) {
          return <Badge variant="warning">Low stock</Badge>;
        }
        return <Badge variant="success">In stock</Badge>;
      },
    },
    ...(showActionsColumn
      ? [
          {
            key: "actions",
            header: "Actions",
            align: "right" as const,
            render: (row: InventoryVariantRow) => {
              const access = getStockActionAccess({
                status: row.status,
                canAdjustPerm,
                canReceivePerm,
                canReadMovementsPerm,
              });
              return (
                <Stack direction="horizontal" gap="1" justify="end">
                  {access.canReceive ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Receive stock for ${row.sku}`}
                      onClick={() => setReceiveTarget(row)}
                    >
                      <QrewIcon name="plus" size={14} />
                      <span>Receive</span>
                    </Button>
                  ) : null}
                  {access.canAdjust ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Adjust stock for ${row.sku}`}
                      onClick={() => setAdjustTarget(row)}
                    >
                      <QrewIcon name="edit" size={14} />
                      <span>Adjust</span>
                    </Button>
                  ) : null}
                  {access.canReadMovements ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`View stock movements for ${row.sku}`}
                      onClick={() => setHistoryTarget(row)}
                    >
                      <QrewIcon name="activity" size={14} />
                    </Button>
                  ) : null}
                </Stack>
              );
            },
          },
        ]
      : []),
  ];

  const tabItems = [
    { id: "stock", label: "Stock levels" },
    ...(canReadMovementsPerm ? [{ id: "history", label: "Movement history" }] : []),
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title="Inventory"
        description="Track stock on hand per variant, receive inbound stock, and audit every movement."
      />

      <Grid columns={{ base: 2, lg: 4 }} gap="4">
        <StatCard label="Active variants" value={String(allVariantRows.length)} />
        <StatCard label="Total on hand" value={String(totalOnHand)} />
        <StatCard label="Low stock alerts" value={String(lowStockCount)} />
        <StatCard label="Out of stock" value={String(outOfStockCount)} />
      </Grid>

      <Tabs activeId={tab} onChange={setTab} items={tabItems} />

      {tab === "stock" ? (
        <>
          <Toolbar>
            <Input
              placeholder="Search product, SKU, or options"
              aria-label="Search inventory"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setStockPage(1);
                setLowStockPage(1);
              }}
            />
            <Checkbox
              label="Low stock only"
              checked={lowStockOnly}
              onChange={(e) => {
                setLowStockOnly(e.target.checked);
                setLowStockPage(1);
              }}
            />
          </Toolbar>

          <DataTable
            columns={stockColumns}
            rows={displayedRows}
            rowKey={(row) => row.id}
            emptyTitle={lowStockOnly ? "No low-stock variants" : "No inventory variants"}
            emptyDescription={
              lowStockOnly
                ? "All active variants are above their low-stock threshold."
                : "Add products and variants to manage stock."
            }
          />

          {activeMeta && activeMeta.totalPages > 1 ? (
            <Stack direction="horizontal" justify="between" align="center">
              <span>
                Page {activeMeta.page} of {activeMeta.totalPages} ({activeMeta.totalItems}{" "}
                {lowStockOnly ? "variants" : "products"})
              </span>
              <Stack direction="horizontal" gap="2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={activeMeta.page <= 1}
                  onClick={() =>
                    lowStockOnly
                      ? setLowStockPage((p) => Math.max(1, p - 1))
                      : setStockPage((p) => Math.max(1, p - 1))
                  }
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={activeMeta.page >= activeMeta.totalPages}
                  onClick={() =>
                    lowStockOnly
                      ? setLowStockPage((p) => Math.min(activeMeta.totalPages, p + 1))
                      : setStockPage((p) => Math.min(activeMeta.totalPages, p + 1))
                  }
                >
                  Next
                </Button>
              </Stack>
            </Stack>
          ) : null}
        </>
      ) : (
        <InventoryMovementHistoryTab tenantId={tenantId} officeId={officeId} />
      )}

      <AdjustStockModal
        key={adjustTarget ? `adjust_${adjustTarget.id}` : "adjust_closed"}
        open={Boolean(adjustTarget)}
        tenantId={tenantId}
        officeId={officeId}
        variant={adjustTarget}
        onClose={() => setAdjustTarget(null)}
      />

      <ReceiveStockModal
        key={receiveTarget ? `receive_${receiveTarget.id}` : "receive_closed"}
        open={Boolean(receiveTarget)}
        tenantId={tenantId}
        officeId={officeId}
        variant={receiveTarget}
        onClose={() => setReceiveTarget(null)}
      />

      <VariantMovementsDrawer
        key={historyTarget ? `history_${historyTarget.id}` : "history_closed"}
        open={Boolean(historyTarget)}
        tenantId={tenantId}
        officeId={officeId}
        variant={historyTarget}
        onClose={() => setHistoryTarget(null)}
      />
    </Stack>
  );
}
