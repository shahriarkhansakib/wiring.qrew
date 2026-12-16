"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  useArchiveCommerceProduct,
  useCommerceFieldDefinitions,
  useCommerceProductDetails,
  useCommerceProducts,
  useCommerceOfficeSettings,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Input,
  PageHeader,
  QrewIcon,
  Select,
  Stack,
  Toolbar,
  type DataTableColumn,
} from "@/components/ui";
import type { CatalogStatus, ProductDto } from "@/contracts";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import { areFieldDefinitionsUnavailable } from "./commerce-field-definitions-helpers";
import { mapCommerceApiErrors, summarizeProductDetail } from "./commerce-products-helpers";
import { CustomFieldsUnavailable } from "./CustomFieldsUnavailable";
import { EcommercePageSkeleton } from "./ecommerce-ui";
import { firstImageUrl } from "./commerce-product-images-helpers";
import { CommerceProductThumb } from "./CommerceProductThumb";
import { CreateCommerceProductModal } from "./modals/CreateCommerceProductModal";
import { EditCommerceProductModal } from "./modals/EditCommerceProductModal";
import { useTerms } from "@/lib/terms";

const PAGE_SIZE = 20;

export function EcommerceProductsView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
}: {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
}) {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canCreateProductPerm = useCan("office.commerce.product.create", officeScope).allowed;
  const canCreateVariantPerm = useCan("office.commerce.variant.create", officeScope).allowed;
  const canUpdateProductPerm = useCan("office.commerce.product.update", officeScope).allowed;
  const canUpdateVariantPerm = useCan("office.commerce.variant.update", officeScope).allowed;
  const canArchiveProduct = useCan("office.commerce.product.archive", officeScope).allowed;

  const canCreateProduct = canCreateProductPerm && canCreateVariantPerm;
  const canUpdateProduct = canUpdateProductPerm || canUpdateVariantPerm;

  const [status, setStatus] = useState<CatalogStatus>("active");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ProductDto | null>(null);

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const productFieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "product");
  const variantFieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "variant");
  const productsQuery = useCommerceProducts(tenantId, officeId, {
    page,
    pageSize: PAGE_SIZE,
    status,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  const archiveMutation = useArchiveCommerceProduct(tenantId, officeId);

  const items = useMemo(() => productsQuery.data?.items ?? [], [productsQuery.data?.items]);
  const productIds = useMemo(() => items.map((p) => p.id), [items]);
  const detailsById = useCommerceProductDetails(tenantId, officeId, productIds);

  if (productsQuery.isPending) return <EcommercePageSkeleton />;

  if (productsQuery.error) {
    return (
      <Stack gap="4">
        <PageHeader title="Products" />
        <OfficeQueryErrorAlert
          error={productsQuery.error}
          title="Could not load products"
          onRetry={() => void productsQuery.refetch()}
        />
      </Stack>
    );
  }

  const productFieldsUnavailable = areFieldDefinitionsUnavailable(productFieldsQuery);
  const variantFieldsUnavailable = areFieldDefinitionsUnavailable(variantFieldsQuery);
  const currency = settingsQuery.data?.currency ?? null;
  const meta = productsQuery.data?.meta ?? {
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: items.length,
    totalPages: 1,
  };
  const inventoryHref = `/office/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(officeSlug)}/inventory`;

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    try {
      await archiveMutation.mutateAsync(archiveTarget.id);
      showToast(`${archiveTarget.name} archived.`, "success");
      setArchiveTarget(null);
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not archive product.", {
        renderedFields: [],
      });
      if (mapped.isUnauthorized) return;
      showToast(mapped.formError ?? "Could not archive product.", "danger");
    }
  }

  const columns: DataTableColumn<ProductDto>[] = [
    {
      key: "name",
      header: "Product",
      render: (p) => (
        <Stack direction="horizontal" gap="2" align="center">
          <CommerceProductThumb url={firstImageUrl(p)} />
          <Button variant="ghost" size="sm" onClick={() => setEditProductId(p.id)}>
            {p.name}
          </Button>
        </Stack>
      ),
    },
    {
      key: "variants",
      header: "Variants",
      align: "right",
      render: (p) => {
        const summary = summarizeProductDetail(detailsById.get(p.id), currency);
        return summary ? String(summary.variantCount) : "…";
      },
    },
    {
      key: "priceRange",
      header: "Price range",
      align: "right",
      render: (p) => {
        const summary = summarizeProductDetail(detailsById.get(p.id), currency);
        return summary ? summary.priceRangeLabel : "…";
      },
    },
    {
      key: "totalStock",
      header: "Total stock",
      align: "right",
      render: (p) => {
        const summary = summarizeProductDetail(detailsById.get(p.id), currency);
        if (!summary) return "…";
        return (
          <Link href={inventoryHref}>
            <Badge variant={summary.hasLowStock ? "warning" : "neutral"}>
              {summary.totalStock}
            </Badge>
          </Link>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (p) => (
        <Badge variant={p.status === "active" ? "success" : "neutral"}>{p.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (p) => (
        <Stack direction="horizontal" gap="1" justify="end">
          <Button
            variant="ghost"
            size="sm"
            aria-label={canUpdateProduct ? `Edit ${p.name}` : `View ${p.name}`}
            onClick={() => setEditProductId(p.id)}
          >
            <QrewIcon name={canUpdateProduct ? "edit" : "eye"} size={15} />
          </Button>
          {p.status === "active" && canArchiveProduct ? (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Archive ${p.name}`}
              onClick={() => setArchiveTarget(p)}
            >
              <QrewIcon name="archive" size={15} />
            </Button>
          ) : null}
        </Stack>
      ),
    },
  ];

  return (
    <Stack gap="4">
      <PageHeader
        title="Products"
        description="Manage products, variants, prices, and custom attributes."
        actions={
          canCreateProduct ? (
            <Button onClick={() => setCreateOpen(true)} data-testid="add-product-btn">
              <QrewIcon name="plus" size={15} />
              <span>Add product</span>
            </Button>
          ) : undefined
        }
      />

      {settingsQuery.isError ? (
        <Alert
          variant="warning"
          title={`${terms.Office} currency unavailable`}
          description={`Could not load ${terms.office} currency settings. Prices are shown without a currency symbol.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => void settingsQuery.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {productFieldsUnavailable || variantFieldsUnavailable ? (
        <CustomFieldsUnavailable
          onRetry={() => {
            void productFieldsQuery.refetch();
            void variantFieldsQuery.refetch();
          }}
        />
      ) : null}

      <Toolbar>
        <Input
          placeholder="Search product name or SKU"
          aria-label="Search products"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Select
          aria-label="Filter by status"
          value={status}
          options={[
            { value: "active", label: "Active" },
            { value: "archived", label: "Archived" },
          ]}
          onChange={(e) => {
            setStatus(e.target.value as CatalogStatus);
            setPage(1);
          }}
        />
      </Toolbar>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(p) => p.id}
        emptyTitle={status === "archived" ? "No archived products" : "No products yet"}
        emptyDescription={
          status === "archived"
            ? "Archived products appear here for reference."
            : "Create your first product with one or more variants."
        }
      />

      {meta.totalPages > 1 ? (
        <Stack direction="horizontal" justify="between" align="center">
          <span>
            Page {meta.page} of {meta.totalPages} ({meta.totalItems} products)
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

      <CreateCommerceProductModal
        key={createOpen ? "create-open" : "create-closed"}
        open={createOpen}
        tenantId={tenantId}
        officeId={officeId}
        currency={currency}
        productFields={productFieldsQuery.data ?? []}
        variantFields={variantFieldsQuery.data ?? []}
        productFieldsUnavailable={productFieldsUnavailable}
        variantFieldsUnavailable={variantFieldsUnavailable}
        onClose={() => setCreateOpen(false)}
        onCreated={(productId) => {
          setCreateOpen(false);
          setEditProductId(productId);
        }}
      />

      <EditCommerceProductModal
        key={editProductId ?? "edit-closed"}
        open={Boolean(editProductId)}
        tenantId={tenantId}
        officeId={officeId}
        tenantSlug={tenantSlug}
        officeSlug={officeSlug}
        productId={editProductId}
        currency={currency}
        productFields={productFieldsQuery.data ?? []}
        variantFields={variantFieldsQuery.data ?? []}
        productFieldsUnavailable={productFieldsUnavailable}
        variantFieldsUnavailable={variantFieldsUnavailable}
        onClose={() => setEditProductId(null)}
      />

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive product"
        description={`Archive ${archiveTarget?.name ?? ""}? Archived products and their variants become read-only while preserving stock and order history.`}
        confirmLabel="Archive"
        variant="danger"
        loading={archiveMutation.isPending}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />
    </Stack>
  );
}
