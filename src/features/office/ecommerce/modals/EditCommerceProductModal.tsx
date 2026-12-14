"use client";

import React, { useState } from "react";
import {
  useAddCommerceVariant,
  useArchiveCommerceVariant,
  useCommerceProduct,
  useUpdateCommerceProduct,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Grid,
  Input,
  Modal,
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { FieldDefinitionDto, ProductDetailDto, ProductVariantDto } from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import { CustomFieldsForm } from "../CustomFieldsForm";
import { VariantEditorCard } from "./VariantEditorCard";

interface EditCommerceProductModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly productId: string | null;
  readonly currency: string | null;
  readonly productFields: readonly FieldDefinitionDto[];
  readonly variantFields: readonly FieldDefinitionDto[];
  readonly onClose: () => void;
}

export function EditCommerceProductModal({
  open,
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  productId,
  currency,
  productFields,
  variantFields,
  onClose,
}: EditCommerceProductModalProps) {
  const detailQuery = useCommerceProduct(tenantId, officeId, open ? productId : null);

  return (
    <Modal open={open} onClose={onClose} title="Edit product & variants" size="xl">
      {detailQuery.isPending ? (
        <Stack direction="vertical" gap="3">
          <Skeleton height="40px" />
          <Skeleton height="160px" />
        </Stack>
      ) : detailQuery.isError || !detailQuery.data ? (
        <Alert
          variant="danger"
          title="Could not load product"
          description={detailQuery.error?.message ?? "Product details unavailable."}
        />
      ) : (
        <EditProductBody
          key={detailQuery.data.updatedAt}
          tenantId={tenantId}
          officeId={officeId}
          tenantSlug={tenantSlug}
          officeSlug={officeSlug}
          product={detailQuery.data}
          currency={currency}
          productFields={productFields}
          variantFields={variantFields}
        />
      )}
    </Modal>
  );
}

function EditProductBody({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  product,
  currency,
  productFields,
  variantFields,
}: {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly product: ProductDetailDto;
  readonly currency: string | null;
  readonly productFields: readonly FieldDefinitionDto[];
  readonly variantFields: readonly FieldDefinitionDto[];
}) {
  const { showToast } = useUiFeedback();
  const officeScope = { type: "office" as const, tenantId, officeId };
  const canUpdateProduct = useCan("office.commerce.product.update", officeScope).allowed;
  const canCreateVariant = useCan("office.commerce.variant.create", officeScope).allowed;
  const canUpdateVariant = useCan("office.commerce.variant.update", officeScope).allowed;
  const canSetPrice = useCan("office.commerce.variant.set_price", officeScope).allowed;
  const canArchiveVariant = useCan("office.commerce.variant.archive", officeScope).allowed;

  const updateProduct = useUpdateCommerceProduct(tenantId, officeId);
  const addVariant = useAddCommerceVariant(tenantId, officeId);
  const archiveVariant = useArchiveCommerceVariant(tenantId, officeId);

  const [name, setName] = useState(product.name);
  const [fields, setFields] = useState<Record<string, unknown>>({ ...product.fields });
  const [prodError, setProdError] = useState<string | null>(null);
  const [prodFieldErrors, setProdFieldErrors] = useState<Record<string, string>>({});

  const [addingVariant, setAddingVariant] = useState(false);
  const [newSku, setNewSku] = useState("");
  const [newPrice, setNewPrice] = useState("0");
  const [newLowStock, setNewLowStock] = useState("0");
  const [newInitialStock, setNewInitialStock] = useState("0");
  const [newOptions, setNewOptions] = useState<Record<string, string>>({});
  const [newVariantFields, setNewVariantFields] = useState<Record<string, unknown>>({});
  const [addError, setAddError] = useState<string | null>(null);
  const [addFieldErrors, setAddFieldErrors] = useState<Record<string, string>>({});

  const [archiveTarget, setArchiveTarget] = useState<ProductVariantDto | null>(null);

  const isArchived = product.status === "archived";
  const inventoryHref = `/office/${encodeURIComponent(tenantSlug)}/${encodeURIComponent(officeSlug)}/inventory`;

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setProdError(null);
    setProdFieldErrors({});
    try {
      await updateProduct.mutateAsync({
        productId: product.id,
        body: { name: name.trim(), fields },
      });
      showToast("Product updated.", "success");
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not update product.", {
        renderedFields: ["name", "fields.*"],
      });
      if (mapped.isUnauthorized) return;
      setProdError(mapped.formError);
      setProdFieldErrors(mapped.fieldErrors);
    }
  }

  async function handleAddVariant(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAddFieldErrors({});
    const parsedPrice = parseMajorInput(newPrice || "0", currency ?? "");
    if (!parsedPrice.ok) {
      setAddFieldErrors({ priceMinor: parsedPrice.message });
      return;
    }
    try {
      await addVariant.mutateAsync({
        productId: product.id,
        body: {
          sku: newSku.trim(),
          options: newOptions,
          priceMinor: parsedPrice.minor,
          lowStockThreshold: Number.parseInt(newLowStock || "0", 10) || 0,
          initialStock: Number.parseInt(newInitialStock || "0", 10) || 0,
          fields: newVariantFields,
        },
      });
      showToast("Variant added.", "success");
      setAddingVariant(false);
      setNewSku("");
      setNewPrice("0");
      setNewLowStock("0");
      setNewInitialStock("0");
      setNewOptions({});
      setNewVariantFields({});
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not add variant.", {
        renderedFields: [
          "sku",
          "priceMinor",
          "lowStockThreshold",
          "initialStock",
          "options",
          "options.*",
          "fields.*",
        ],
      });
      if (mapped.isUnauthorized) return;
      setAddError(mapped.formError);
      setAddFieldErrors(mapped.fieldErrors);
    }
  }

  async function handleConfirmArchiveVariant() {
    if (!archiveTarget) return;
    try {
      await archiveVariant.mutateAsync(archiveTarget.id);
      showToast(`Variant ${archiveTarget.sku} archived.`, "success");
      setArchiveTarget(null);
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not archive variant.", {
        renderedFields: [],
      });
      if (mapped.isUnauthorized) return;
      showToast(mapped.formError ?? "Could not archive variant.", "danger");
    }
  }

  return (
    <Stack direction="vertical" gap="5">
      {isArchived ? (
        <Alert
          variant="info"
          title="Archived product"
          description="Archived products and their variants are read-only."
        />
      ) : null}

      <form onSubmit={(e) => void handleSaveProduct(e)}>
        <Stack direction="vertical" gap="3">
          {prodError ? <Alert variant="danger" title="Update failed" description={prodError} /> : null}
          <Input
            label="Product name"
            required
            disabled={isArchived || !canUpdateProduct}
            value={name}
            error={prodFieldErrors.name}
            onChange={(e) => setName(e.target.value)}
          />
          <CustomFieldsForm
            title="Product custom fields"
            definitions={productFields}
            values={fields}
            onChange={setFields}
            errors={prodFieldErrors}
            errorPrefix="fields"
            disabled={isArchived || !canUpdateProduct}
          />
          {!isArchived && canUpdateProduct ? (
            <Stack direction="horizontal" justify="end">
              <Button type="submit" size="sm" variant="primary" loading={updateProduct.isPending}>
                Save product
              </Button>
            </Stack>
          ) : null}
        </Stack>
      </form>

      <Stack direction="vertical" gap="3">
        <Stack direction="horizontal" justify="between" align="center" wrap gap="2">
          <h4>Variants ({product.variants.length})</h4>
          {!isArchived && canCreateVariant ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setAddingVariant((v) => !v)}
            >
              <QrewIcon name="plus" size={14} />
              <span>{addingVariant ? "Cancel new variant" : "Add variant"}</span>
            </Button>
          ) : null}
        </Stack>

        {addingVariant ? (
          <Card>
            <CardHeader>
              <CardTitle>New variant</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleAddVariant(e)}>
                <Stack direction="vertical" gap="3">
                  {addError ? <Alert variant="danger" title="Could not add variant" description={addError} /> : null}
                  {addFieldErrors.options ? (
                    <Alert variant="danger" title="Options error" description={addFieldErrors.options} />
                  ) : null}
                  {product.optionNames.length > 0 ? (
                    <Grid columns={{ base: 1, sm: 2 }} gap="3">
                      {product.optionNames.map((optName) => (
                        <Input
                          key={optName}
                          label={optName}
                          required
                          value={newOptions[optName] ?? ""}
                          error={addFieldErrors[`options.${optName}`]}
                          onChange={(e) =>
                            setNewOptions((prev) => ({ ...prev, [optName]: e.target.value }))
                          }
                        />
                      ))}
                    </Grid>
                  ) : null}
                  <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="3">
                    <Input
                      label="SKU"
                      required
                      value={newSku}
                      error={addFieldErrors.sku}
                      onChange={(e) => setNewSku(e.target.value)}
                    />
                    <Input
                      label={currency ? `Price (${currency})` : "Price"}
                      required
                      value={newPrice}
                      error={addFieldErrors.priceMinor}
                      onChange={(e) => setNewPrice(e.target.value)}
                    />
                    <Input
                      label="Low-stock threshold"
                      type="number"
                      min={0}
                      value={newLowStock}
                      error={addFieldErrors.lowStockThreshold}
                      onChange={(e) => setNewLowStock(e.target.value)}
                    />
                    <Input
                      label="Opening stock"
                      type="number"
                      min={0}
                      value={newInitialStock}
                      error={addFieldErrors.initialStock}
                      onChange={(e) => setNewInitialStock(e.target.value)}
                    />
                  </Grid>
                  <CustomFieldsForm
                    definitions={variantFields}
                    values={newVariantFields}
                    onChange={setNewVariantFields}
                    errors={addFieldErrors}
                    errorPrefix="fields"
                  />
                  <Stack direction="horizontal" justify="end">
                    <Button type="submit" size="sm" variant="primary" loading={addVariant.isPending}>
                      Add variant
                    </Button>
                  </Stack>
                </Stack>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {product.variants.map((variant) => (
          <VariantEditorCard
            key={variant.id}
            tenantId={tenantId}
            officeId={officeId}
            variant={variant}
            optionNames={product.optionNames}
            currency={currency}
            variantFields={variantFields}
            inventoryHref={inventoryHref}
            isProductArchived={isArchived}
            canUpdateVariant={canUpdateVariant}
            canSetPrice={canSetPrice}
            canArchiveVariant={canArchiveVariant}
            onRequestArchive={setArchiveTarget}
          />
        ))}
      </Stack>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title="Archive variant"
        description={`Archive variant ${archiveTarget?.sku ?? ""}? Archived variants become read-only while preserving stock and order history.`}
        confirmLabel="Archive"
        variant="danger"
        loading={archiveVariant.isPending}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchiveVariant()}
      />
    </Stack>
  );
}
