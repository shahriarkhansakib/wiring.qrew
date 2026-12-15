"use client";

import React, { useState } from "react";
import {
  useArchiveCommerceVariant,
  useCommerceProduct,
  useUpdateCommerceProduct,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  ConfirmDialog,
  Input,
  Modal,
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { FieldDefinitionDto, ProductDetailDto, ProductVariantDto } from "@/contracts";
import { renderedErrorTargets } from "../commerce-field-definitions-helpers";
import { mapCommerceApiErrors } from "../commerce-products-helpers";
import { CustomFieldsForm } from "../CustomFieldsForm";
import { CustomFieldsUnavailable } from "../CustomFieldsUnavailable";
import { ProductImagesField } from "../ProductImagesField";
import { AddVariantForm } from "./AddVariantForm";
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
  readonly productFieldsUnavailable: boolean;
  readonly variantFieldsUnavailable: boolean;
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
  productFieldsUnavailable,
  variantFieldsUnavailable,
  onClose,
}: EditCommerceProductModalProps) {
  const detailQuery = useCommerceProduct(tenantId, officeId, open ? productId : null);
  const { showToast } = useUiFeedback();
  const [uploading, setUploading] = useState(false);

  function handleClose() {
    if (uploading) {
      showToast("Images are still uploading. Wait for them to finish before closing.", "warning");
      return;
    }
    onClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title="Edit product & variants" size="xl">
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
          productFieldsUnavailable={productFieldsUnavailable}
          variantFieldsUnavailable={variantFieldsUnavailable}
          onUploadingChange={setUploading}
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
  productFieldsUnavailable,
  variantFieldsUnavailable,
  onUploadingChange,
}: {
  readonly onUploadingChange: (uploading: boolean) => void;
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly product: ProductDetailDto;
  readonly currency: string | null;
  readonly productFields: readonly FieldDefinitionDto[];
  readonly variantFields: readonly FieldDefinitionDto[];
  readonly productFieldsUnavailable: boolean;
  readonly variantFieldsUnavailable: boolean;
}) {
  const { showToast } = useUiFeedback();
  const officeScope = { type: "office" as const, tenantId, officeId };
  const canUpdateProduct = useCan("office.commerce.product.update", officeScope).allowed;
  const canCreateVariant = useCan("office.commerce.variant.create", officeScope).allowed;
  const canUpdateVariant = useCan("office.commerce.variant.update", officeScope).allowed;
  const canSetPrice = useCan("office.commerce.variant.set_price", officeScope).allowed;
  const canArchiveVariant = useCan("office.commerce.variant.archive", officeScope).allowed;

  const updateProduct = useUpdateCommerceProduct(tenantId, officeId);
  const archiveVariant = useArchiveCommerceVariant(tenantId, officeId);

  const [name, setName] = useState(product.name);
  const [fields, setFields] = useState<Record<string, unknown>>({ ...product.fields });
  const [prodError, setProdError] = useState<string | null>(null);
  const [prodFieldErrors, setProdFieldErrors] = useState<Record<string, string>>({});

  const [addingVariant, setAddingVariant] = useState(false);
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
        body: { name: name.trim(), ...(productFieldsUnavailable ? {} : { fields }) },
      });
      showToast("Product updated.", "success");
    } catch (error) {
      const mapped = mapCommerceApiErrors(error, "Could not update product.", {
        renderedFields: renderedErrorTargets(["name", "fields.*"], productFieldsUnavailable),
      });
      if (mapped.isUnauthorized) return;
      setProdError(mapped.formError);
      setProdFieldErrors(mapped.fieldErrors);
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

      {productFieldsUnavailable || variantFieldsUnavailable ? <CustomFieldsUnavailable /> : null}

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

      <ProductImagesField
        tenantId={tenantId}
        officeId={officeId}
        product={product}
        canEdit={canUpdateProduct}
        onUploadingChange={onUploadingChange}
      />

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

        <AddVariantForm
          open={addingVariant}
          tenantId={tenantId}
          officeId={officeId}
          product={product}
          currency={currency}
          variantFields={variantFields}
          variantFieldsUnavailable={variantFieldsUnavailable}
          onAdded={() => setAddingVariant(false)}
        />

        {product.variants.map((variant) => (
          <VariantEditorCard
            key={variant.id}
            tenantId={tenantId}
            officeId={officeId}
            variant={variant}
            optionNames={product.optionNames}
            currency={currency}
            variantFields={variantFields}
            variantFieldsUnavailable={variantFieldsUnavailable}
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
