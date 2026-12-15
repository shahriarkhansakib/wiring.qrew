"use client";

import React, { useEffect, useState } from "react";
import {
  useCommerceImagesUnavailable,
  useDeleteCommerceProductImage,
  useReorderCommerceProductImages,
  useUpdateCommerceProductImage,
  useUploadCommerceProductImage,
  type ImageUploadStep,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, ConfirmDialog, Input, QrewIcon, Select, Stack } from "@/components/ui";
import { MAX_PRODUCT_IMAGES, type ProductDetailDto, type ProductImageDto } from "@/contracts";
import {
  ACCEPT_ATTRIBUTE,
  MAX_IMAGE_MB,
  imageErrorMessage,
  isRetryableUploadError,
  moveImageId,
  planUploads,
  sortedImages,
  variantLabel,
} from "./commerce-product-images-helpers";
import { createUploadQueue, type UploadQueue } from "./commerce-upload-queue";
import styles from "./ProductImagesField.module.css";

interface UploadItem {
  readonly key: string;
  readonly file: File;
  readonly status: "queued" | ImageUploadStep | "failed";
  readonly error?: string;
  readonly retryable?: boolean;
}

const STEP_LABEL: Record<UploadItem["status"], string> = {
  queued: "Waiting",
  preparing: "Preparing…",
  uploading: "Uploading…",
  saving: "Saving…",
  failed: "Failed",
};

let uploadCounter = 0;

/**
 * Add, reorder, describe, assign to a variant and remove the images of one product.
 * Files go straight to object storage (upload URL, PUT, confirm), one after another.
 */
export function ProductImagesField({
  tenantId,
  officeId,
  product,
  canEdit,
  onUploadingChange,
}: {
  readonly tenantId: string;
  readonly officeId: string;
  readonly product: ProductDetailDto;
  readonly canEdit: boolean;
  /** Reports whether uploads are queued or running, so the editor can keep itself open. */
  readonly onUploadingChange?: (uploading: boolean) => void;
}) {
  const { showToast } = useUiFeedback();
  const unavailable = useCommerceImagesUnavailable(tenantId, officeId);
  const upload = useUploadCommerceProductImage(tenantId, officeId);
  const reorder = useReorderCommerceProductImages(tenantId, officeId);
  const update = useUpdateCommerceProductImage(tenantId, officeId);
  const remove = useDeleteCommerceProductImage(tenantId, officeId);

  const [queue, setQueue] = useState<UploadItem[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ProductImageDto | null>(null);

  const images = sortedImages(product.images);
  const editable = canEdit && product.status === "active" && !unavailable;
  const variants = product.variants.filter((variant) => variant.status === "active");
  const variantOptions = [
    { value: "", label: "Whole product" },
    ...variants.map((variant) => ({ value: variant.id, label: variantLabel(variant) })),
  ];
  // Alt text saves on blur: that save must not disable the controls the user is moving to.
  const busy = reorder.isPending || remove.isPending;
  const [altResets, setAltResets] = useState<Record<string, number>>({});
  const [uploads] = useState<UploadQueue<UploadItem>>(() =>
    createUploadQueue<UploadItem>(async () => {})
  );
  const uploading = queue.some((item) => item.status !== "failed");

  // The editor refuses to close while a file is on its way.
  useEffect(() => {
    onUploadingChange?.(uploading);
    return () => onUploadingChange?.(false);
  }, [uploading, onUploadingChange]);

  function patchItem(key: string, change: Partial<UploadItem>) {
    setQueue((items) => items.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }

  async function runUpload(item: UploadItem) {
    try {
      await upload.mutateAsync({
        productId: product.id,
        file: item.file,
        onStep: (step) => patchItem(item.key, { status: step, error: undefined }),
      });
      setQueue((items) => items.filter((other) => other.key !== item.key));
    } catch (error) {
      patchItem(item.key, {
        status: "failed",
        error: imageErrorMessage(error, "Could not upload this image."),
        retryable: isRetryableUploadError(error),
      });
    }
  }

  useEffect(() => {
    uploads.setRunner(runUpload);
  });

  async function startUploads(files: readonly File[]) {
    if (!editable || files.length === 0) return;
    const plan = planUploads(files, images.length + uploads.pending());
    setNotices(plan.rejected);
    setActionError(null);
    const items = plan.accepted.map((file) => ({
      key: `upload-${(uploadCounter += 1)}`,
      file,
      status: "queued" as const,
    }));
    if (items.length === 0) return;
    setQueue((existing) => [...existing, ...items]);
    await uploads.enqueue(items);
  }

  function retry(item: UploadItem) {
    patchItem(item.key, { status: "queued", error: undefined });
    void uploads.enqueue([{ ...item, status: "queued" }]);
  }

  async function saveOrder(ids: string[]) {
    setActionError(null);
    try {
      await reorder.mutateAsync({ productId: product.id, imageIds: ids });
    } catch (error) {
      setActionError(imageErrorMessage(error, "Could not reorder the images."));
    }
  }

  function moveImage(from: number, to: number) {
    const next = moveImageId(
      images.map((image) => image.id),
      from,
      to
    );
    if (next) void saveOrder(next);
  }

  async function changeImage(
    image: ProductImageDto,
    body: { alt?: string | null; variantId?: string | null }
  ) {
    setActionError(null);
    try {
      await update.mutateAsync({ productId: product.id, imageId: image.id, body });
    } catch (error) {
      setAltResets((resets) => ({ ...resets, [image.id]: (resets[image.id] ?? 0) + 1 }));
      setActionError(imageErrorMessage(error, "Could not update the image."));
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    try {
      await remove.mutateAsync({ productId: product.id, imageId: removeTarget.id });
      showToast("Image removed.", "success");
      setRemoveTarget(null);
    } catch (error) {
      setRemoveTarget(null);
      setActionError(imageErrorMessage(error, "Could not remove the image."));
    }
  }

  function onDrop(event: React.DragEvent) {
    event.preventDefault();
    setDropActive(false);
    void startUploads(Array.from(event.dataTransfer.files));
  }

  return (
    <Stack direction="vertical" gap="3">
      <Stack direction="horizontal" justify="between" align="center" wrap gap="2">
        <h4>
          Images ({images.length}/{MAX_PRODUCT_IMAGES})
        </h4>
      </Stack>

      {unavailable ? (
        <Alert
          variant="info"
          title="Image storage is not set up"
          description="Images can be added once your workspace has image storage. Everything else on this product still works."
        />
      ) : null}

      {editable ? (
        <label
          className={`${styles.dropzone} ${dropActive ? styles.dropzoneActive : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDropActive(true);
          }}
          onDragLeave={() => setDropActive(false)}
          onDrop={onDrop}
        >
          <QrewIcon name="upload" size={20} />
          <span className={styles.dropTitle}>Drop images here or choose files</span>
          <span className={styles.dropHint}>
            JPEG, PNG or WebP, up to {MAX_IMAGE_MB} MB each. The first image is the product
            picture.
          </span>
          <Input
            type="file"
            multiple
            accept={ACCEPT_ATTRIBUTE}
            aria-label="Choose product images"
            containerClassName={styles.fileInput}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              void startUploads(files);
            }}
          />
        </label>
      ) : null}

      {notices.map((notice, index) => (
        <Alert key={`${index}-${notice}`} variant="warning" title={notice} />
      ))}
      {actionError ? <Alert variant="danger" title={actionError} /> : null}

      {queue.length > 0 ? (
        <ul className={styles.queue} aria-label="Uploads">
          {queue.map((item) => (
            <li key={item.key} className={styles.queueRow}>
              <span className={styles.queueName}>{item.file.name}</span>
              <span
                className={item.status === "failed" ? styles.queueFailed : styles.queueStatus}
                role={item.status === "failed" ? "alert" : "status"}
              >
                {item.status === "failed" ? item.error : STEP_LABEL[item.status]}
              </span>
              {item.status === "failed" ? (
                <Stack direction="horizontal" gap="1">
                  {item.retryable ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<QrewIcon name="refresh" size={14} />}
                      onClick={() => retry(item)}
                    >
                      Retry
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Dismiss ${item.file.name}`}
                    iconOnly
                    onClick={() => setQueue((items) => items.filter((other) => other.key !== item.key))}
                  >
                    <QrewIcon name="close" size={14} />
                  </Button>
                </Stack>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {images.length === 0 && queue.length === 0 && !unavailable ? (
        <p className={styles.empty}>This product has no images yet.</p>
      ) : (
        <ul className={styles.grid} aria-label="Product images">
          {images.map((image, index) => (
            <li
              key={image.id}
              className={`${styles.tile} ${dragIndex === index ? styles.tileDragging : ""}`}
              draggable={editable && !busy}
              onDragStart={() => setDragIndex(index)}
              onDragEnd={() => setDragIndex(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                // A file dropped on a tile must not make the browser open it.
                event.preventDefault();
                if (dragIndex === null) return;
                moveImage(dragIndex, index);
                setDragIndex(null);
              }}
            >
              <div className={styles.frame}>
                {/* Storage URLs are external and unknown to next/image. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className={styles.image}
                  src={image.url}
                  alt={image.alt ?? product.name}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                />
                <span className={styles.position}>{index + 1}</span>
              </div>
              {editable ? (
                <>
                  <Input
                    key={`${image.alt ?? ""}-${altResets[image.id] ?? 0}`}
                    size="sm"
                    aria-label={`Alt text for image ${index + 1}`}
                    placeholder="Alt text"
                    maxLength={200}
                    defaultValue={image.alt ?? ""}
                    disabled={busy}
                    onBlur={(event) => {
                      const next = event.target.value.trim();
                      if (next !== (image.alt ?? "")) {
                        void changeImage(image, { alt: next === "" ? null : next });
                      }
                    }}
                  />
                  <Select
                    size="sm"
                    aria-label={`Variant for image ${index + 1}`}
                    value={image.variantId ?? ""}
                    options={variantOptions}
                    disabled={busy}
                    onChange={(event) =>
                      void changeImage(image, { variantId: event.target.value || null })
                    }
                  />
                  <Stack direction="horizontal" gap="1" justify="between">
                    <Stack direction="horizontal" gap="1">
                      <Button
                        size="sm"
                        variant="secondary"
                        iconOnly
                        aria-label={`Move image ${index + 1} earlier`}
                        disabled={busy || index === 0}
                        onClick={() => moveImage(index, index - 1)}
                      >
                        <QrewIcon name="chevronLeft" size={14} />
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        iconOnly
                        aria-label={`Move image ${index + 1} later`}
                        disabled={busy || index === images.length - 1}
                        onClick={() => moveImage(index, index + 1)}
                      >
                        <QrewIcon name="chevronRight" size={14} />
                      </Button>
                    </Stack>
                    <Button
                      size="sm"
                      variant="danger-soft"
                      iconOnly
                      aria-label={`Remove image ${index + 1}`}
                      disabled={busy}
                      onClick={() => setRemoveTarget(image)}
                    >
                      <QrewIcon name="trash" size={14} />
                    </Button>
                  </Stack>
                </>
              ) : image.alt ? (
                <span className={styles.caption}>{image.alt}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove image"
        description="Remove this image from the product? The file is deleted and cannot be restored."
        confirmLabel="Remove"
        variant="danger"
        loading={remove.isPending}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => void confirmRemove()}
      />
    </Stack>
  );
}
