"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ProductDetailDto, ProductImageDto, UpdateImageRequest } from "@/contracts";
import { ApiError } from "../errors";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

/** `503`: Qrew has no object storage (R2) configured; product DTOs then carry no images. */
export const IMAGES_NOT_CONFIGURED_CODE = "IMAGES_NOT_CONFIGURED";

export type ImageUploadStep = "preparing" | "uploading" | "saving";

/** True once an image call answered `503 IMAGES_NOT_CONFIGURED`; the UI hides the upload area. */
export function useCommerceImagesUnavailable(tenantId: string, officeId: string): boolean {
  const { data } = useQuery({
    queryKey: queryKeys.commerce.imagesUnavailable(tenantId, officeId),
    queryFn: () => false,
    initialData: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
  return data;
}

function rememberUnavailable(qc: QueryClient, tenantId: string, officeId: string, error: unknown) {
  if (error instanceof ApiError && error.code === IMAGES_NOT_CONFIGURED_CODE) {
    qc.setQueryData(queryKeys.commerce.imagesUnavailable(tenantId, officeId), true);
  }
}

/** Codes that mean the cached images are out of date with the server. */
const STALE_IMAGE_CODES = ["IMAGE_ORDER_INVALID", "IMAGE_NOT_FOUND"];

/** On a stale-image error, refetch the product detail and the products list. */
export function invalidateStaleImages(
  qc: QueryClient,
  tenantId: string,
  officeId: string,
  productId: string,
  error: unknown
): void {
  if (!(error instanceof ApiError) || !STALE_IMAGE_CODES.includes(error.code)) return;
  void qc.invalidateQueries({
    queryKey: queryKeys.commerce.productDetail(tenantId, officeId, productId),
  });
  void qc.invalidateQueries({ queryKey: queryKeys.commerce.products(tenantId, officeId).slice(0, 5) });
}

function clearUnavailable(qc: QueryClient, tenantId: string, officeId: string) {
  qc.setQueryData(queryKeys.commerce.imagesUnavailable(tenantId, officeId), false);
}

function setImages(
  qc: QueryClient,
  tenantId: string,
  officeId: string,
  productId: string,
  next: (images: ProductImageDto[]) => ProductImageDto[]
) {
  // An image call worked, so storage is configured after all.
  clearUnavailable(qc, tenantId, officeId);
  qc.setQueryData<ProductDetailDto>(
    queryKeys.commerce.productDetail(tenantId, officeId, productId),
    (product) => (product ? { ...product, images: next(product.images) } : product)
  );
  void qc.invalidateQueries({ queryKey: queryKeys.commerce.all(tenantId, officeId) });
}

/**
 * One file: ask for an upload URL, PUT the file straight to object storage, then confirm it.
 * A retry runs all three again, so an expired URL needs no special case.
 */
export function useUploadCommerceProductImage(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      productId: string;
      file: File;
      variantId?: string;
      alt?: string;
      onStep?: (step: ImageUploadStep) => void;
    }) => {
      const { productId, file, variantId, alt, onStep } = input;
      onStep?.("preparing");
      const upload = await api.commerce.requestImageUpload(tenantId, officeId, productId, {
        contentType: file.type as "image/jpeg" | "image/png" | "image/webp",
        bytes: file.size,
        ...(variantId ? { variantId } : {}),
      });
      onStep?.("uploading");
      await api.commerce.putImageFile(upload.uploadUrl, file);
      onStep?.("saving");
      return api.commerce.confirmImage(tenantId, officeId, productId, {
        storageKey: upload.storageKey,
        ...(variantId ? { variantId } : {}),
        ...(alt ? { alt } : {}),
      });
    },
    onSuccess: (image, { productId }) => {
      setImages(qc, tenantId, officeId, productId, (images) => [...images, image]);
    },
    onError: (error) => rememberUnavailable(qc, tenantId, officeId, error),
  });
}

export function useReorderCommerceProductImages(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, imageIds }: { productId: string; imageIds: string[] }) =>
      api.commerce.reorderImages(tenantId, officeId, productId, { imageIds }),
    onSuccess: ({ items }, { productId }) => setImages(qc, tenantId, officeId, productId, () => items),
    onError: (error, { productId }) => {
      rememberUnavailable(qc, tenantId, officeId, error);
      invalidateStaleImages(qc, tenantId, officeId, productId, error);
    },
  });
}

export function useUpdateCommerceProductImage(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      productId,
      imageId,
      body,
    }: {
      productId: string;
      imageId: string;
      body: UpdateImageRequest;
    }) => api.commerce.updateImage(tenantId, officeId, productId, imageId, body),
    onSuccess: (image, { productId }) =>
      setImages(qc, tenantId, officeId, productId, (images) =>
        images.map((existing) => (existing.id === image.id ? image : existing))
      ),
    onError: (error, { productId }) => {
      rememberUnavailable(qc, tenantId, officeId, error);
      invalidateStaleImages(qc, tenantId, officeId, productId, error);
    },
  });
}

export function useDeleteCommerceProductImage(tenantId: string, officeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, imageId }: { productId: string; imageId: string }) =>
      api.commerce.deleteImage(tenantId, officeId, productId, imageId),
    onSuccess: (_result, { productId, imageId }) =>
      setImages(qc, tenantId, officeId, productId, (images) =>
        images.filter((image) => image.id !== imageId)
      ),
    onError: (error, { productId }) => {
      rememberUnavailable(qc, tenantId, officeId, error);
      invalidateStaleImages(qc, tenantId, officeId, productId, error);
    },
  });
}
