"use client";

import React, { useState } from "react";
import {
  useEcommerceProducts,
  useEcommerceStockMovements,
  useEcommerceSuppliers,
  useOfficeSettings,
} from "@/api";
import {
  Button,
  DataTable,
  EmptyState,
  Grid,
  Input,
  PageHeader,
  QrewIcon,
  Select,
  Stack,
  StatCard,
  Tabs,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { EcommerceProductDto, StockMovementDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  ECOMMERCE_CATEGORIES,
  formatIsoDateTime,
  getAvailableUnits,
} from "./ecommerce-helpers";
import {
  EcommercePageSkeleton,
  LayoutToggle,
  ProductThumb,
  StockStatusBadge,
} from "./ecommerce-ui";
import { StockFormModal, StockHistoryModal } from "./modals/StockModals";
import styles from "./ecommerce.module.css";

export function EcommerceInventoryView({ officeId }: { officeId: string }) {
  const [tab, setTab] = useState("stock");
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("list");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [stockModal, setStockModal] = useState<{
    action: "add" | "reduce";
    productId: string;
  } | null>(null);
  const [historyProduct, setHistoryProduct] = useState<EcommerceProductDto | null>(null);

  const settingsQuery = useOfficeSettings(officeId);
  const productsQuery = useEcommerceProducts(officeId, {
    lifecycleStatus: "active",
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(statusFilter
      ? { stockStatus: statusFilter as "in_stock" | "low_stock" | "out_of_stock" }
      : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    pageSize: 100,
  });
  const movementsQuery = useEcommerceStockMovements(officeId, {
    ...(search.trim() ? { search: search.trim() } : {}),
    pageSize: 100,
  });
  const suppliersQuery = useEcommerceSuppliers(officeId, {
    lifecycleStatus: "active",
    pageSize: 100,
  });

  if (settingsQuery.isPending || productsQuery.isPending) return <EcommercePageSkeleton />;
  const firstError = settingsQuery.error ?? productsQuery.error ?? movementsQuery.error;
  if (firstError) {
    return (
      <Stack gap="4">
        <PageHeader title="Inventory" />
        <OfficeQueryErrorAlert
          error={firstError}
          title="Could not load inventory"
          onRetry={() => {
            void settingsQuery.refetch();
            void productsQuery.refetch();
            void movementsQuery.refetch();
          }}
        />
      </Stack>
    );
  }

  const currency = settingsQuery.data?.currency ?? "USD";
  const products = productsQuery.data?.items ?? [];
  const movements = movementsQuery.data?.items ?? [];
  const suppliers = suppliersQuery.data?.items ?? [];

  const totalOnHand = products.reduce((s, p) => s + p.stock, 0);
  const lowCount = products.filter(
    (p) => getAvailableUnits(p) > 0 && getAvailableUnits(p) <= p.minimum
  ).length;
  const outCount = products.filter((p) => getAvailableUnits(p) <= 0).length;

  const stockColumns: DataTableColumn<EcommerceProductDto>[] = [
    {
      key: "product",
      header: "Product",
      render: (p) => (
        <div className={styles.clickableCell}>
          <ProductThumb product={p} />
          <Stack gap="0-5">
            <strong>{p.name}</strong>
            <span className={styles.metaText}>{formatIsoDateTime(p.updatedAt)}</span>
          </Stack>
        </div>
      ),
    },
    { key: "sku", header: "SKU", render: (p) => <span className={styles.mono}>{p.sku}</span> },
    { key: "category", header: "Category", render: (p) => p.category },
    { key: "onHand", header: "On hand", align: "right", render: (p) => String(p.stock) },
    { key: "committed", header: "Committed", align: "right", render: (p) => String(p.committed) },
    {
      key: "available",
      header: "Available",
      align: "right",
      render: (p) => String(getAvailableUnits(p)),
    },
    {
      key: "unavailable",
      header: "Unavailable",
      align: "right",
      render: (p) => String(p.unavailable),
    },
    { key: "incoming", header: "Incoming", align: "right", render: (p) => String(p.incoming) },
    { key: "status", header: "Stock status", render: (p) => <StockStatusBadge product={p} /> },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <Stack direction="horizontal" gap="1" justify="end">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Add stock for ${p.name}`}
            onClick={() => setStockModal({ action: "add", productId: p.id })}
          >
            <QrewIcon name="plus" size={14} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Reduce stock for ${p.name}`}
            disabled={getAvailableUnits(p) <= 0}
            onClick={() => setStockModal({ action: "reduce", productId: p.id })}
          >
            <QrewIcon name="minus" size={14} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`View stock history for ${p.name}`}
            onClick={() => setHistoryProduct(p)}
          >
            <QrewIcon name="activity" size={14} />
          </Button>
        </Stack>
      ),
    },
  ];

  const movementColumns: DataTableColumn<StockMovementDto>[] = [
    { key: "date", header: "Date", render: (m) => formatIsoDateTime(m.createdAt) },
    { key: "product", header: "Product", render: (m) => `${m.productName} (${m.sku})` },
    { key: "type", header: "Type", render: (m) => m.transactionType },
    { key: "reason", header: "Reason", render: (m) => m.reason },
    {
      key: "change",
      header: "Change",
      align: "right",
      render: (m) => `${m.change > 0 ? "+" : ""}${m.change}`,
    },
    {
      key: "cost",
      header: "Cost",
      align: "right",
      render: (m) =>
        m.purchaseCostMinor !== null ? formatMoney(m.purchaseCostMinor, m.currency) : "—",
    },
    { key: "by", header: "By", render: (m) => m.performedBy },
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title="Inventory"
        actions={
          <Button
            disabled={!products.length}
            onClick={() => {
              if (products[0]) setStockModal({ action: "add", productId: products[0].id });
            }}
          >
            <QrewIcon name="plus" size={15} />
            <span>Add stock</span>
          </Button>
        }
      />

      <Grid columns={{ base: 2, lg: 4 }} gap="4">
        <StatCard label="Total products" value={String(products.length)} />
        <StatCard label="Total on-hand stock" value={String(totalOnHand)} />
        <StatCard label="Low stock items" value={String(lowCount)} />
        <StatCard label="Out of stock items" value={String(outCount)} />
      </Grid>

      <Tabs
        activeId={tab}
        onChange={setTab}
        items={[
          { id: "stock", label: "Stock" },
          { id: "history", label: "Stock history" },
        ]}
      />

      <Toolbar>
        <Input
          placeholder="Product name or SKU"
          aria-label="Search inventory"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {tab === "stock" ? (
          <>
            <Select
              aria-label="Stock status filter"
              value={statusFilter}
              options={[
                { value: "", label: "All statuses" },
                { value: "in_stock", label: "In Stock" },
                { value: "low_stock", label: "Low Stock" },
                { value: "out_of_stock", label: "Out of Stock" },
              ]}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
            <Select
              aria-label="Category filter"
              value={categoryFilter}
              options={[
                { value: "", label: "All categories" },
                ...ECOMMERCE_CATEGORIES.map((c) => ({ value: c, label: c })),
              ]}
              onChange={(e) => setCategoryFilter(e.target.value)}
            />
            <LayoutToggle mode={layoutMode} onChange={setLayoutMode} />
          </>
        ) : null}
      </Toolbar>

      {tab === "stock" ? (
        layoutMode === "list" ? (
          <DataTable
            columns={stockColumns}
            rows={products}
            rowKey={(p) => p.id}
            emptyTitle="No inventory items"
            emptyDescription="Add products to manage stock."
          />
        ) : products.length ? (
          <div className={styles.inventoryGrid}>
            {products.map((p) => (
              <article key={p.id} className={styles.card}>
                <div className={styles.inventoryMedia}>
                  {p.image?.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={styles.mediaImg} src={p.image.url} alt={p.name} />
                  ) : (
                    <div className={styles.mediaPlaceholder}>
                      <QrewIcon name="camera" size={24} />
                    </div>
                  )}
                  <div className={styles.mediaBadge}>
                    <StockStatusBadge product={p} />
                  </div>
                </div>
                <div className={styles.cardBody}>
                  <span className={styles.metaText}>
                    {p.category} · {p.sku}
                  </span>
                  <h3 className={styles.cardTitle}>{p.name}</h3>
                  <div className={styles.stockStats}>
                    <div className={styles.stockStat}>
                      <span className={styles.stockStatLabel}>On hand</span>
                      <span className={styles.stockStatValue}>{p.stock}</span>
                    </div>
                    <div className={styles.stockStat}>
                      <span className={styles.stockStatLabel}>Committed</span>
                      <span className={styles.stockStatValue}>{p.committed}</span>
                    </div>
                    <div className={styles.stockStat}>
                      <span className={styles.stockStatLabel}>Available</span>
                      <span className={styles.stockStatValue}>{getAvailableUnits(p)}</span>
                    </div>
                    <div className={styles.stockStat}>
                      <span className={styles.stockStatLabel}>Unavailable</span>
                      <span className={styles.stockStatValue}>{p.unavailable}</span>
                    </div>
                    <div className={styles.stockStat}>
                      <span className={styles.stockStatLabel}>Incoming</span>
                      <span className={styles.stockStatValue}>{p.incoming}</span>
                    </div>
                  </div>
                  <div className={styles.cardFooter}>
                    <span className={styles.metaText}>{formatIsoDateTime(p.updatedAt)}</span>
                    <Stack direction="horizontal" gap="1">
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Add stock for ${p.name}`}
                        onClick={() => setStockModal({ action: "add", productId: p.id })}
                      >
                        <QrewIcon name="plus" size={14} />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Reduce stock for ${p.name}`}
                        disabled={getAvailableUnits(p) <= 0}
                        onClick={() => setStockModal({ action: "reduce", productId: p.id })}
                      >
                        <QrewIcon name="minus" size={14} />
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`View stock history for ${p.name}`}
                        onClick={() => setHistoryProduct(p)}
                      >
                        <QrewIcon name="activity" size={14} />
                      </Button>
                    </Stack>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState title="No inventory items" description="Add products to manage stock." />
        )
      ) : (
        <DataTable
          columns={movementColumns}
          rows={movements}
          rowKey={(m) => m.id}
          emptyTitle="No stock history"
          emptyDescription="Stock adjustments and order fulfillments will appear here."
        />
      )}

      {stockModal ? (
        <StockFormModal
          key={`${stockModal.action}_${stockModal.productId}`}
          open
          officeId={officeId}
          currency={currency}
          action={stockModal.action}
          products={products}
          suppliers={suppliers}
          initialProductId={stockModal.productId}
          onClose={() => setStockModal(null)}
        />
      ) : null}

      <StockHistoryModal
        open={Boolean(historyProduct)}
        product={historyProduct}
        movements={movements}
        onClose={() => setHistoryProduct(null)}
      />
    </Stack>
  );
}
