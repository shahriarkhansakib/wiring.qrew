"use client";

import React, { useMemo, useState } from "react";
import {
  useArchiveEcommerceProduct,
  useEcommerceOrders,
  useEcommerceProducts,
  useEcommerceReviews,
  useOfficeConfig,
  useOfficeSettings,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Input,
  PageHeader,
  QrewIcon,
  Select,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { EcommerceProductDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { buildConfiguredFieldColumns, OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  ECOMMERCE_CATEGORIES,
  sortProducts,
} from "./ecommerce-helpers";
import {
  EcommercePageSkeleton,
  LayoutToggle,
  ProductThumb,
  RatingSummary,
  StockStatusBadge,
} from "./ecommerce-ui";
import { ProductDetailsModal } from "./modals/ProductDetailsModal";
import { ProductFormModal } from "./modals/ProductFormModal";
import { ProductGridCard } from "./ProductGridCard";
import styles from "./ecommerce.module.css";

const CORE_PRODUCT_KEYS = new Set(["name", "sku", "price", "category", "description", "minimum"]);

export function EcommerceProductsView({ officeId }: { officeId: string }) {
  const { showToast } = useUiFeedback();
  const [showArchived, setShowArchived] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("list");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [sortBy, setSortBy] = useState("name");

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<EcommerceProductDto | null>(null);
  const [detailsProduct, setDetailsProduct] = useState<EcommerceProductDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<EcommerceProductDto | null>(null);

  const settingsQuery = useOfficeSettings(officeId);
  const configQuery = useOfficeConfig(officeId);
  const productsQuery = useEcommerceProducts(officeId, {
    lifecycleStatus: showArchived ? "archived" : "active",
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(stockFilter
      ? { stockStatus: stockFilter as "in_stock" | "low_stock" | "out_of_stock" }
      : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
    pageSize: 100,
  });
  const reviewsQuery = useEcommerceReviews(officeId, { pageSize: 100 });
  const ordersQuery = useEcommerceOrders(officeId, { pageSize: 100 });
  const archiveMutation = useArchiveEcommerceProduct(officeId);

  const products = useMemo(
    () => sortProducts(productsQuery.data?.items ?? [], sortBy, reviewsQuery.data?.items ?? []),
    [productsQuery.data?.items, sortBy, reviewsQuery.data?.items]
  );
  const reviews = reviewsQuery.data?.items ?? [];
  const orders = ordersQuery.data?.items ?? [];
  const pageFields = configQuery.data?.pages.products ?? [];

  if (settingsQuery.isPending || productsQuery.isPending) return <EcommercePageSkeleton />;
  const firstError = settingsQuery.error ?? productsQuery.error ?? configQuery.error;
  if (firstError) {
    return (
      <Stack gap="4">
        <PageHeader title="Products" />
        <OfficeQueryErrorAlert
          error={firstError}
          title="Could not load products"
          onRetry={() => {
            void settingsQuery.refetch();
            void productsQuery.refetch();
            void configQuery.refetch();
          }}
        />
      </Stack>
    );
  }

  const currency = settingsQuery.data?.currency ?? "USD";

  const handleConfirmArchiveToggle = async () => {
    if (!archiveTarget) return;
    const nextArchived = archiveTarget.lifecycleStatus !== "archived";
    try {
      await archiveMutation.mutateAsync({
        productId: archiveTarget.id,
        body: { archived: nextArchived },
      });
      showToast(
        nextArchived
          ? `${archiveTarget.name} archived.`
          : `${archiveTarget.name} restored.`,
        "success"
      );
      setArchiveTarget(null);
    } catch {
      showToast("Could not update product archive status.", "danger");
    }
  };

  const configuredCols = buildConfiguredFieldColumns<EcommerceProductDto>(
    pageFields.filter((f) => !CORE_PRODUCT_KEYS.has(f.key)),
    (p) => p.fields
  );

  const columns: DataTableColumn<EcommerceProductDto>[] = [
    {
      key: "name",
      header: "Product",
      render: (p) => (
        <div className={styles.clickableCell}>
          <ProductThumb product={p} />
          <Button variant="ghost" size="sm" onClick={() => setDetailsProduct(p)}>
            {p.name}
          </Button>
        </div>
      ),
    },
    { key: "sku", header: "SKU", render: (p) => <span className={styles.mono}>{p.sku}</span> },
    {
      key: "price",
      header: "Price",
      align: "right",
      render: (p) => formatMoney(p.priceMinor, p.currency),
    },
    {
      key: "rating",
      header: "Rating",
      render: (p) => <RatingSummary productId={p.id} reviews={reviews} />,
    },
    {
      key: "stockStatus",
      header: "Stock status",
      render: (p) => <StockStatusBadge product={p} />,
    },
    ...configuredCols,
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <Stack direction="horizontal" gap="1" justify="end">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`View ${p.name}`}
            onClick={() => setDetailsProduct(p)}
          >
            <QrewIcon name="eye" size={15} />
          </Button>
          {p.lifecycleStatus === "active" ? (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit ${p.name}`}
              onClick={() => {
                setEditingProduct(p);
                setFormOpen(true);
              }}
            >
              <QrewIcon name="edit" size={15} />
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            aria-label={
              p.lifecycleStatus === "archived" ? `Restore ${p.name}` : `Archive ${p.name}`
            }
            onClick={() => setArchiveTarget(p)}
          >
            <QrewIcon
              name={p.lifecycleStatus === "archived" ? "refresh" : "archive"}
              size={15}
            />
          </Button>
        </Stack>
      ),
    },
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title="Products"
        description={showArchived ? "Restore archived products." : undefined}
        actions={
          <Stack direction="horizontal" gap="2">
            <Button
              variant={showArchived ? "primary" : "secondary"}
              onClick={() => setShowArchived((v) => !v)}
            >
              <QrewIcon name="archive" size={15} />
              <span>{showArchived ? "Active products" : "Archived"}</span>
            </Button>
            <Button
              onClick={() => {
                setEditingProduct(null);
                setFormOpen(true);
              }}
            >
              <QrewIcon name="plus" size={15} />
              <span>Add product</span>
            </Button>
          </Stack>
        }
      />

      <Toolbar>
        <Input
          placeholder="Search name, SKU, or category"
          aria-label="Search products"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          aria-label="Filter by category"
          value={categoryFilter}
          options={[
            { value: "", label: "All categories" },
            ...ECOMMERCE_CATEGORIES.map((c) => ({ value: c, label: c })),
          ]}
          onChange={(e) => setCategoryFilter(e.target.value)}
        />
        <Select
          aria-label="Filter by stock status"
          value={stockFilter}
          options={[
            { value: "", label: "All stock" },
            { value: "in_stock", label: "In Stock" },
            { value: "low_stock", label: "Low Stock" },
            { value: "out_of_stock", label: "Out of Stock" },
          ]}
          onChange={(e) => setStockFilter(e.target.value)}
        />
        <Select
          aria-label="Sort products"
          value={sortBy}
          options={[
            { value: "name", label: "Name" },
            { value: "price-asc", label: "Price: low to high" },
            { value: "price-desc", label: "Price: high to low" },
            { value: "stock-desc", label: "Available stock" },
            { value: "rating-desc", label: "Rating" },
          ]}
          onChange={(e) => setSortBy(e.target.value)}
        />
        <LayoutToggle mode={layoutMode} onChange={setLayoutMode} />
      </Toolbar>

      {layoutMode === "list" ? (
        <DataTable
          columns={columns}
          rows={products}
          rowKey={(p) => p.id}
          emptyTitle={showArchived ? "No archived products" : "No products yet"}
          emptyDescription={
            showArchived
              ? "Archived products will appear here and can be restored anytime."
              : "Add your first product to start managing inventory and orders."
          }
        />
      ) : products.length ? (
        <div className={styles.productGrid}>
          {products.map((p) => (
            <ProductGridCard
              key={p.id}
              product={p}
              reviews={reviews}
              onView={setDetailsProduct}
              onEdit={(target) => {
                setEditingProduct(target);
                setFormOpen(true);
              }}
              onArchiveToggle={setArchiveTarget}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title={showArchived ? "No archived products" : "No products yet"}
          description="Try clearing filters or add a new product."
        />
      )}

      <ProductFormModal
        key={editingProduct?.id ?? (formOpen ? "new" : "closed")}
        open={formOpen}
        officeId={officeId}
        currency={currency}
        product={editingProduct}
        pageFields={pageFields}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
      />

      <ProductDetailsModal
        key={detailsProduct?.id ?? "none"}
        open={Boolean(detailsProduct)}
        officeId={officeId}
        product={detailsProduct}
        reviews={reviews}
        orders={orders}
        onClose={() => setDetailsProduct(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={
          archiveTarget?.lifecycleStatus === "archived"
            ? "Restore product"
            : "Archive product"
        }
        description={
          archiveTarget?.lifecycleStatus === "archived"
            ? `Restore ${archiveTarget?.name} to active catalog?`
            : `Archive ${archiveTarget?.name}? Archived products become read-only while preserving order and stock history.`
        }
        confirmLabel={
          archiveTarget?.lifecycleStatus === "archived" ? "Restore" : "Archive"
        }
        variant={archiveTarget?.lifecycleStatus === "archived" ? "default" : "danger"}
        loading={archiveMutation.isPending}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchiveToggle()}
      />
    </Stack>
  );
}
