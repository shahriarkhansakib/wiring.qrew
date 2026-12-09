"use client";

import React, { useState } from "react";
import {
  isApiError,
  useCreateEcommerceProduct,
  useUpdateEcommerceProduct,
  useUploadProductImage,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Grid,
  Input,
  Modal,
  QrewIcon,
  Select,
  Stack,
  Textarea,
} from "@/components/ui";
import {
  ALLOWED_PRODUCT_IMAGE_MIME_TYPES,
  MAX_PRODUCT_IMAGE_BYTES,
  type CurrencyCode,
  type EcommerceProductDto,
  type OfficeConfiguredFields,
  type OfficePageFieldConfigDto,
} from "@/contracts";
import { minorToInputValue, parseMajorInput } from "@/lib/money";
import { ConfiguredFieldsInputs, extractApiErrors } from "../../office-ui-helpers";
import { ECOMMERCE_CATEGORIES } from "../ecommerce-helpers";
import styles from "../ecommerce.module.css";

const CORE_PRODUCT_KEYS = new Set(["name", "sku", "price", "category", "description", "minimum"]);

export function ProductFormModal({
  open,
  officeId,
  currency,
  product,
  pageFields,
  onClose,
}: {
  open: boolean;
  officeId: string;
  currency: CurrencyCode;
  product: EcommerceProductDto | null;
  pageFields: readonly OfficePageFieldConfigDto[];
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const createMutation = useCreateEcommerceProduct(officeId);
  const updateMutation = useUpdateEcommerceProduct(officeId);
  const uploadMutation = useUploadProductImage(officeId);

  const isEditing = Boolean(product);
  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [category, setCategory] = useState(product?.category ?? ECOMMERCE_CATEGORIES[0]);
  const [priceInput, setPriceInput] = useState(
    product ? minorToInputValue(product.priceMinor, product.currency) : ""
  );
  const [minimum, setMinimum] = useState(product ? String(product.minimum) : "5");
  const [initialStock, setInitialStock] = useState("0");
  const [description, setDescription] = useState(product?.description ?? "");
  const [fields, setFields] = useState<OfficeConfiguredFields>(product?.fields ?? {});
  const [uploadedObjectKey, setUploadedObjectKey] = useState<string | null | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(product?.image?.url ?? null);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = updateMutation.error ?? createMutation.error ?? uploadMutation.error;
  const { fieldErrors, formError } = extractApiErrors(activeError);
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setLocalError(null);
    if (
      !ALLOWED_PRODUCT_IMAGE_MIME_TYPES.includes(
        file.type as (typeof ALLOWED_PRODUCT_IMAGE_MIME_TYPES)[number]
      )
    ) {
      setLocalError("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
      setLocalError("Choose an image smaller than 2 MB.");
      return;
    }
    try {
      const presigned = await uploadMutation.mutateAsync(file);
      setUploadedObjectKey(presigned.objectKey);
      setPreviewUrl(presigned.assetUrl);
    } catch {
      // handled by uploadMutation.error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const parsedPrice = parseMajorInput(priceInput, currency);
    if (!parsedPrice.ok || parsedPrice.minor < 0) {
      setLocalError(parsedPrice.ok ? `Enter a valid price in ${currency}.` : parsedPrice.message);
      return;
    }
    const priceMinor = parsedPrice.minor;
    const minNum = Number.parseInt(minimum, 10);
    if (!Number.isInteger(minNum) || minNum < 0) {
      setLocalError("Low stock threshold must be a whole number.");
      return;
    }

    try {
      if (product) {
        await updateMutation.mutateAsync({
          productId: product.id,
          body: {
            name: name.trim(),
            sku: sku.trim(),
            priceMinor,
            category: category.trim(),
            description: description.trim(),
            minimum: minNum,
            ...(uploadedObjectKey !== undefined ? { imageObjectKey: uploadedObjectKey } : {}),
            ...(Object.keys(fields).length > 0 ? { fields } : {}),
          },
        });
        showToast("Product updated.", "success");
      } else {
        const initStockNum = Number.parseInt(initialStock, 10) || 0;
        await createMutation.mutateAsync({
          name: name.trim(),
          sku: sku.trim(),
          priceMinor,
          category: category.trim(),
          description: description.trim(),
          minimum: minNum,
          initialStock: Math.max(0, initStockNum),
          ...(uploadedObjectKey ? { imageObjectKey: uploadedObjectKey } : {}),
          ...(Object.keys(fields).length > 0 ? { fields } : {}),
        });
        showToast("Product added.", "success");
      }
      onClose();
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        showToast("This product no longer exists.", "warning");
        onClose();
      }
    }
  };

  const categoryOptions = ECOMMERCE_CATEGORIES.map((c) => ({ value: c, label: c }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? "Edit product" : "Add product"}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="ec-product-modal-form" loading={isSubmitting}>
            {isEditing ? "Save product" : "Add product"}
          </Button>
        </>
      }
    >
      <form id="ec-product-modal-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {localError || formError ? (
            <Alert variant="danger" title={localError ?? formError ?? "Unable to save product"} />
          ) : null}

          <div className={styles.photoSplit}>
            <div className={styles.photoDropPane}>
              <label
                className={styles.photoFrame}
                htmlFor="ec-product-image-file"
                aria-label="Choose product image"
                title="Choose product image"
              >
                {previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className={styles.photoPreview} src={previewUrl} alt="Product preview" />
                ) : (
                  <span className={styles.photoPlaceholder} aria-hidden="true">
                    <QrewIcon name="camera" size={32} />
                  </span>
                )}
                <span className={styles.photoBadge} aria-hidden="true">
                  <QrewIcon name="plus" size={16} />
                </span>
              </label>
              <Input
                id="ec-product-image-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Product image upload"
                containerClassName={styles.hiddenInput}
                onChange={(e) => {
                  void handleFileSelected(e.target.files?.[0]);
                }}
              />
            </div>

            <Stack gap="3">
              <Input
                label="Product name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={fieldErrors.name}
              />
              <Select
                label="Category"
                required
                value={category}
                options={categoryOptions}
                onChange={(e) => setCategory(e.target.value)}
                error={fieldErrors.category}
              />
            </Stack>
          </div>

          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label="SKU"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              error={fieldErrors.sku}
            />
            <Input
              label={`Price (${currency})`}
              required
              inputMode="decimal"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
              error={fieldErrors.priceMinor}
            />
            {!isEditing ? (
              <Input
                label="Initial stock"
                type="number"
                min={0}
                value={initialStock}
                onChange={(e) => setInitialStock(e.target.value)}
                error={fieldErrors.initialStock}
              />
            ) : null}
            <Input
              label="Low stock threshold"
              type="number"
              min={0}
              required
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
              error={fieldErrors.minimum}
            />
          </Grid>

          <Textarea
            label="Description"
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={fieldErrors.description}
          />

          <ConfiguredFieldsInputs
            fieldConfigs={pageFields.filter((f) => !CORE_PRODUCT_KEYS.has(f.key))}
            values={fields}
            onChange={(key, value) => setFields((prev) => ({ ...prev, [key]: value }))}
            fieldErrors={fieldErrors}
          />
        </Stack>
      </form>
    </Modal>
  );
}
